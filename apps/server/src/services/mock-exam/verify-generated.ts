import {
  derivePredictExpected,
  ExerciseKitError,
  gradeSubmission,
  observeSymptom,
  parseSpec,
  type CheckResult,
  type FillBlankSpec,
  type FindBugLineSpec,
  type PredictExpected,
  type PredictOutputSpec,
} from '@proginone/exercise-kit';
import { formatValue, type RunResult } from '@proginone/run-contract';

/**
 * Execution-verification verdict of one AI-generated mock exam candidate (D-104). The browser
 * ran the hidden plans from `POST /generated-exercises/:id/run-plan`; this decides the verdict
 * with the same rules as content-cli's `verify/*` (docs/design/content-and-exercises.md#검증
 * 파이프라인). The browser posts the verdict to the common
 * `POST /mock-exams/:id/verifications`.
 */

const PREDICT_RUNS = 3;
/** Graded by the server outside the sandbox (acorn, html-validate), not by a run. */
const SERVER_CHECK_KINDS = new Set(['static', 'html-valid']);

const REASON_LABELS: Readonly<Record<string, string>> = {
  MISMATCH: '값이 기대와 다릅니다',
  MISSING_IDENTIFIER: '이름을 찾지 못했습니다',
  NOT_CALLABLE: '함수가 아닙니다',
  THREW: '오류가 났습니다',
  DID_NOT_THROW: '오류가 나지 않았습니다',
  MUTATED_ARGS: '인자를 바꿨습니다',
  SAME_REFERENCE: '같은 참조를 돌려줬습니다',
  CIRCULAR_VALUE: '순환 참조 값입니다',
  TRUNCATED_VALUE: '값이 너무 커서 잘렸습니다',
  NOT_FOUND: '요소를 찾지 못했습니다',
  INVALID_SELECTOR: '선택자가 잘못되었습니다',
  NOT_OBSERVED: '관측되지 않았습니다',
  STEP_TIMEOUT: '관측 단계가 시간 안에 끝나지 않았습니다',
  STEP_ERROR: '관측 단계에서 오류가 났습니다',
  VIOLATION: '조건을 만족하지 않습니다',
  RUN_FAILED: '실행이 실패했습니다',
};

const STATUS_PROBLEMS: Partial<Record<RunResult['status'], string>> = {
  timeout: '시간 안에 끝나지 않았습니다(timeout)',
  loop_limit: '반복 한도를 넘어 중단되었습니다(loop_limit)',
  crashed: '실행 환경이 비정상 종료했습니다(crashed)',
  aborted: '실행이 중단되었습니다(aborted)',
};

const kitMessage = (error: unknown) =>
  error instanceof ExerciseKitError
    ? [error.message, ...error.details].join(': ')
    : error instanceof Error
      ? error.message
      : String(error);

function runProblems(run: RunResult): string[] {
  const problems = run.errors.map((e) => `${e.name}: ${e.message}`);
  const status = STATUS_PROBLEMS[run.status];
  if (status) problems.unshift(status);
  return problems;
}

function describeCheck(check: CheckResult): string {
  const name = check.description ? `"${check.id}" (${check.description})` : `"${check.id}"`;
  const reason = check.reason ? (REASON_LABELS[check.reason] ?? check.reason) : '실패';
  return `${name}: ${reason}`;
}

function summarizeExpected(expected: PredictExpected): string {
  const clip = (s: string) => (s.length > 120 ? `${s.slice(0, 119)}…` : s);
  switch (expected.kind) {
    case 'console':
      return clip(`콘솔 ${String(expected.lines.length)}줄: ${expected.lines.join(' ⏎ ')}`);
    case 'value':
      return clip(`값 ${formatValue(expected.value)}`);
    case 'error':
      return expected.thrown ? `오류 ${expected.name ?? '(이름 없음)'}` : '오류 없음';
    case 'choice':
      return `선택지 ${expected.choiceId}`;
  }
}

interface CodeCase {
  reference: unknown;
  baseline: unknown;
  baselineLabel: string;
}

interface FileSet {
  files: { path: string; content: string }[];
}

function codeCase(type: string, spec: unknown): CodeCase | string | null {
  switch (type) {
    case 'implement_function': {
      const s = spec as { starter: FileSet; solution: FileSet };
      return { reference: s.solution, baseline: s.starter, baselineLabel: '시작 코드' };
    }
    case 'fix_bug': {
      const s = spec as { buggy: FileSet; solution: FileSet };
      return { reference: s.solution, baseline: s.buggy, baselineLabel: '버그 코드' };
    }
    case 'fill_blank': {
      const s = spec as FillBlankSpec;
      if (s.mode !== 'code') return null;
      const missing = s.blanks.filter((b) => b.accept.length === 0).map((b) => b.id);
      if (missing.length > 0)
        return `코드 모드 빈칸에는 참조 정답으로 쓸 accept 예시가 하나 이상 필요합니다: ${missing.join(', ')}`;
      return {
        reference: { blanks: Object.fromEntries(s.blanks.map((b) => [b.id, b.accept[0] ?? ''])) },
        baseline: { blanks: Object.fromEntries(s.blanks.map((b) => [b.id, ''])) },
        baselineLabel: '빈칸을 비운 코드',
      };
    }
    default:
      return null;
  }
}

const describeSymptom = (spec: FindBugLineSpec) =>
  'console' in spec.symptomCheck
    ? `출력 ${spec.symptomCheck.console.join(' ⏎ ') || '없음'}`
    : `오류 ${spec.symptomCheck.error}`;

export interface GeneratedVerdict {
  status: 'pass' | 'fail';
  expected?: unknown;
  messages: string[];
}

export interface GeneratedVerificationRun {
  case: string;
  result: RunResult;
}

const fail = (messages: string[]): GeneratedVerdict => ({
  status: 'fail',
  messages: messages.slice(0, 20),
});
const pass = (messages: string[], expected?: unknown): GeneratedVerdict =>
  expected === undefined
    ? { status: 'pass', messages: messages.slice(0, 20) }
    : { status: 'pass', expected, messages: messages.slice(0, 20) };

/** Verdict of one draft candidate from the sandbox runs the creation screen posted. */
export function verifyGenerated(
  type: string,
  rawSpec: unknown,
  runs: readonly GeneratedVerificationRun[],
): GeneratedVerdict {
  const of = (name: string) => runs.filter((r) => r.case === name).map((r) => r.result);
  try {
    if (type === 'predict_output') {
      const { expected: _stored, ...rawSpecWithoutKey } = rawSpec as Record<string, unknown>;
      const spec = parseSpec('predict_output', rawSpecWithoutKey) as PredictOutputSpec;
      const results = of('predict');
      if (results.length !== PREDICT_RUNS) {
        return fail([`기대값을 계산하려면 실행 결과가 ${String(PREDICT_RUNS)}개 필요합니다`]);
      }
      const keys: PredictExpected[] = [];
      for (const [i, run] of results.entries()) {
        try {
          keys.push(derivePredictExpected(spec, run));
        } catch (error) {
          return fail([
            `실행 결과로 기대값을 만들 수 없습니다(${String(i + 1)}번째 실행): ${kitMessage(error)}`,
            ...runProblems(run),
          ]);
        }
      }
      const [first] = keys;
      if (!first) return fail(['실행 결과가 없습니다']);
      if (keys.some((k) => JSON.stringify(k) !== JSON.stringify(first))) {
        return fail([
          `같은 코드를 ${String(PREDICT_RUNS)}번 실행한 결과가 서로 다릅니다(결정론 위반). 무작위 값·현재 시각·타이머 순서에 기대는 코드는 예측 문제로 쓸 수 없습니다`,
        ]);
      }
      return pass([`기대값 ${summarizeExpected(first)}`], first);
    }

    if (type === 'find_bug_line') {
      const spec = parseSpec('find_bug_line', rawSpec) as FindBugLineSpec;
      const [buggyRun] = of('buggy');
      if (!buggyRun) return fail(['버그 코드 실행 결과가 없습니다']);
      const buggy = observeSymptom(spec.symptomCheck, buggyRun);
      if (!buggy.shown) {
        return fail([
          `버그 코드가 symptomCheck의 증상(${describeSymptom(spec)})을 내지 않습니다`,
          `버그 코드 실행: ${buggy.summary}`,
        ]);
      }
      const [fixedRun] = of('fixed');
      if (!fixedRun) return fail(['고친 코드 실행 결과가 없습니다']);
      const fixed = observeSymptom(spec.symptomCheck, fixedRun);
      if (fixed.shown || !fixed.clean) {
        return fail([
          fixed.shown
            ? 'fixedCode에도 같은 증상이 남아 있습니다'
            : 'fixedCode가 오류 없이 실행되어야 합니다',
          `fixedCode 실행: ${fixed.summary}`,
        ]);
      }
      return pass([`버그 코드는 증상(${buggy.summary})을 내고, fixedCode는 ${fixed.summary}`]);
    }

    const parsed = parseSpec(type, rawSpec);
    const built = codeCase(type, parsed);
    if (typeof built === 'string') return fail([built]);
    if (built === null) return fail(['실행할 코드가 없는 유형입니다']);

    const [refRun] = of('reference');
    if (!refRun) return fail(['참조 정답 실행 결과가 없습니다']);
    const refGrade = gradeSubmission({
      typeId: type,
      spec: parsed,
      answer: built.reference,
      run: refRun,
    });
    const refRequired = (refGrade.checkResults ?? []).filter(
      (c) => c.required && !SERVER_CHECK_KINDS.has(c.kind),
    );
    if (refRequired.length === 0) {
      return fail(['실행으로 확인하는 필수 체크가 없습니다(정적 체크만으로는 판정하지 않습니다)']);
    }
    const refFailed = refRequired.filter((c) => !c.passed);
    if (refFailed.length > 0) {
      return fail([
        `참조 정답이 필수 체크 ${String(refFailed.length)}개를 통과하지 못합니다`,
        ...refFailed.map(describeCheck),
        ...runProblems(refRun),
      ]);
    }

    const [baseRun] = of('baseline');
    if (!baseRun) return fail(['기준 코드 실행 결과가 없습니다']);
    const baseGrade = gradeSubmission({
      typeId: type,
      spec: parsed,
      answer: built.baseline,
      run: baseRun,
    });
    const baseRequired = (baseGrade.checkResults ?? []).filter(
      (c) => c.required && !SERVER_CHECK_KINDS.has(c.kind),
    );
    const baseFailed = baseRequired.filter((c) => !c.passed);
    if (baseFailed.length === 0) {
      return fail([
        `${built.baselineLabel}가 이미 모든 필수 체크를 통과합니다. 학습자가 아무것도 고치지 않아도 정답이 됩니다`,
      ]);
    }
    return pass([
      `참조 정답은 필수 체크 ${String(refRequired.length)}개 통과, ${built.baselineLabel}는 ${String(baseFailed.length)}개 실패`,
    ]);
  } catch (error) {
    return fail([`실행 검증을 할 수 없습니다: ${kitMessage(error)}`]);
  }
}
