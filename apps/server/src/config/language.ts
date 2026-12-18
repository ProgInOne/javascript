import {
  assembleParsons,
  parsonsReferenceAnswer,
  registry,
  type FillBlankSpec,
  type FindBugLineSpec,
  type FixBugSpec,
  type ImplementFunctionSpec,
  type ParsonsSpec,
  type PredictOutputSpec,
  type WebTaskSpec,
} from '@proginone/exercise-kit';
import {
  formatValue,
  parseRunResult,
  runResultSchema,
  type RunResult,
} from '@proginone/run-contract';
import {
  RUN_CONSOLE_KEEP,
  RUN_RESULT_MAX_BYTES,
  type RunResultJson,
} from '@proginone/learner-store/json';
import { defineLanguageKit } from '@proginone/server-kit/language';
import type { SolutionView } from '@proginone/shared';

/** Exercise types whose answer is editor files (`{ files }`) and keep a server-side draft. */
export const CODE_EXERCISE_TYPES = ['implement_function', 'fix_bug', 'web_task'] as const;

/**
 * This app's language for the common learning layer (D-100): the JavaScript exercise registry,
 * browser-run results (the client runs the plan in the sandbox and sends the result), "정답 보기"
 * for the JavaScript exercise types and which exercises and lesson examples keep code drafts.
 */
/**
 * The registry the common server reads. `find_bug_line` is left out of the mock exam's
 * runtime-generation types for now: the common mock exam service selects execution verification
 * by `requiresRun`, and `find_bug_line` grades without a run (its generated `fixedCode` and
 * `symptomCheck` still need execution verification, which core does not yet request for it).
 * Remove this filter once the service asks for that verification.
 */
const serverRegistry: typeof registry = {
  ...registry,
  implementedExerciseTypes: () =>
    registry.implementedExerciseTypes().filter((type) => type !== 'find_bug_line'),
};

export const JS_LANGUAGE = defineLanguageKit({
  registry: serverRegistry,
  runSource: {
    kind: 'client',
    // The run result comes from learner code in the browser: untrusted input.
    parse: parseRunResult,
    store: storedRun,
    statusOf: (run: RunResult) => run.status,
  },
  solutionView: jsSolutionView,
  answerView: jsAnswerView,
  drafts: {
    exerciseTypes: CODE_EXERCISE_TYPES,
    // Runnable `js`/`html`/`web` examples, unless marked `editable={false}`.
    isEditableExample: (props) =>
      (props['lang'] === 'js' || props['lang'] === 'html' || props['lang'] === 'web') &&
      props['editable'] !== false,
  },
});

/** Trims a run result for storage: first 200 console entries, at most 64KB. */
export function storedRun(run: RunResult): RunResultJson {
  let result = run;
  let truncated = run.consoleTruncated;
  if (result.console.length > RUN_CONSOLE_KEEP) {
    result = {
      ...result,
      console: result.console.slice(0, RUN_CONSOLE_KEEP),
      consoleTruncated: true,
    };
    truncated = true;
  }
  if (JSON.stringify(result).length > RUN_RESULT_MAX_BYTES) {
    result = { ...result, console: [], observations: [], consoleTruncated: true };
    truncated = true;
  }
  // learner-store keeps any JSON object here (D-099); the run's shape is this app's contract.
  return { v: 1, truncated, result: runResultSchema.parse(result) };
}

/**
 * "정답 보기" for the JavaScript exercise types (D-010; the common choice types are in
 * server-kit). Gets a validated spec; hidden checks and misconception maps are never shown.
 */
export function jsSolutionView(typeId: string, spec: unknown): SolutionView | undefined {
  switch (typeId) {
    case 'fill_blank': {
      const s = spec as FillBlankSpec;
      return {
        kind: 'blanks',
        blanks: s.blanks.map((b) => ({ id: b.id, answer: b.accept[0] ?? null })),
      };
    }
    case 'predict_output': {
      const expected = (spec as PredictOutputSpec).expected;
      const choices = (spec as PredictOutputSpec).choices ?? [];
      switch (expected?.kind) {
        case 'console':
          return { kind: 'console', lines: expected.lines };
        case 'value':
          return { kind: 'value', text: formatValue(expected.value) };
        case 'error':
          return { kind: 'error', thrown: expected.thrown, name: expected.name ?? null };
        case 'choice':
          return {
            kind: 'choice',
            choiceId: expected.choiceId,
            text: choices.find((c) => c.id === expected.choiceId)?.text ?? '',
          };
        default:
          return { kind: 'none' };
      }
    }
    case 'find_bug_line': {
      const s = spec as FindBugLineSpec;
      const cause = s.causeOptions?.find((c) => c.correct)?.text;
      const lines = `${s.bugLines.join(', ')}번 줄이에요.`;
      return { kind: 'text', text: cause ? `${lines} 이유: ${cause}` : lines };
    }
    case 'parsons': {
      const s = spec as ParsonsSpec;
      return {
        kind: 'files',
        files: [{ path: 'main.js', content: `${assembleParsons(s, parsonsReferenceAnswer(s))}\n` }],
      };
    }
    case 'implement_function':
      return { kind: 'files', files: filesOf((spec as ImplementFunctionSpec).solution.files) };
    case 'fix_bug':
      return { kind: 'files', files: filesOf((spec as FixBugSpec).solution.files) };
    case 'web_task':
      return { kind: 'files', files: filesOf((spec as WebTaskSpec).solution.files) };
    default:
      return undefined;
  }
}

function filesOf(files: readonly { path: string; content: string }[]) {
  return files.map((f) => ({ path: f.path, content: f.content }));
}

/**
 * The learner's stored answer for the JavaScript exercise types (the mistake notes' "내 답").
 * Texts come from the validated spec; answers that no longer parse show as `none`.
 */
export function jsAnswerView(
  typeId: string,
  spec: unknown,
  answer: unknown,
): SolutionView | undefined {
  const a = answer as Record<string, unknown>;
  switch (typeId) {
    case 'fill_blank': {
      const s = spec as FillBlankSpec;
      const blanks = (a['blanks'] ?? {}) as Record<string, unknown>;
      return {
        kind: 'blanks',
        blanks: s.blanks.map((b) => ({
          id: b.id,
          answer:
            typeof blanks[b.id] === 'string' && Object.hasOwn(blanks, b.id)
              ? String(blanks[b.id])
              : null,
        })),
      };
    }
    case 'predict_output': {
      const s = spec as PredictOutputSpec;
      if (typeof a['console'] === 'string')
        return { kind: 'console', lines: a['console'].split('\n') };
      if (typeof a['value'] === 'string') return { kind: 'value', text: a['value'] };
      if (typeof a['choiceId'] === 'string') {
        const id = a['choiceId'];
        return {
          kind: 'choice',
          choiceId: id,
          text: (s.choices ?? []).find((c) => c.id === id)?.text ?? '',
        };
      }
      const error = a['error'] as { thrown?: unknown; name?: unknown } | undefined;
      if (error && typeof error.thrown === 'boolean') {
        return {
          kind: 'error',
          thrown: error.thrown,
          name: typeof error.name === 'string' ? error.name : null,
        };
      }
      return { kind: 'none' };
    }
    case 'find_bug_line': {
      const s = spec as FindBugLineSpec;
      if (typeof a['line'] !== 'number') return { kind: 'none' };
      const cause = s.causeOptions?.find((c) => c.id === a['causeId'])?.text;
      const line = `${String(a['line'])}번 줄이라고 답했어요.`;
      return { kind: 'text', text: cause ? `${line} 이유: ${cause}` : line };
    }
    case 'parsons': {
      const s = spec as ParsonsSpec;
      if (!Array.isArray(a['order'])) return { kind: 'none' };
      const code = assembleParsons(s, { order: a['order'] as ParsonsSpecOrder });
      return { kind: 'files', files: [{ path: 'main.js', content: `${code}\n` }] };
    }
    case 'implement_function':
    case 'fix_bug':
    case 'web_task': {
      if (!Array.isArray(a['files'])) return { kind: 'none' };
      return {
        kind: 'files',
        files: (a['files'] as { path?: unknown; content?: unknown }[]).map((f) => ({
          path: typeof f.path === 'string' ? f.path : '',
          content: typeof f.content === 'string' ? f.content : '',
        })),
      };
    }
    default:
      return undefined;
  }
}

type ParsonsSpecOrder = Parameters<typeof assembleParsons>[1]['order'];
