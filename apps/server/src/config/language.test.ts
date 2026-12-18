import { parseSpec } from '@proginone/exercise-kit';
import type { ConsoleEntry, RunResult } from '@proginone/run-contract';
import { runSourceFor } from '@proginone/server-kit/language';
import { solutionViewSchema } from '@proginone/shared';
import { describe, expect, it } from 'vitest';
import { CORRECT, WRONG } from '../test/answers.ts';
import { ANSWER_MARKERS, EX, FIXTURE_EXERCISES } from '../test/content-fixture.ts';
import { jsAnswerView, JS_LANGUAGE, jsSolutionView, storedRun } from './language.ts';

/** The common choice types are viewed by server-kit; this app adds the JavaScript types. */
const CHOICE_TYPES = new Set(['mcq_single', 'mcq_multi', 'true_false']);
const JS_FIXTURES = FIXTURE_EXERCISES.filter((e) => !CHOICE_TYPES.has(e.type));

const fixture = (id: string) => {
  const ex = FIXTURE_EXERCISES.find((e) => e.id === id);
  if (!ex) throw new Error(`no fixture ${id}`);
  return ex;
};
const viewOf = (id: string) => {
  const ex = fixture(id);
  return jsSolutionView(ex.type, parseSpec(ex.type, ex.spec));
};
const answerOf = (id: string, answer: unknown) => {
  const ex = fixture(id);
  return jsAnswerView(ex.type, parseSpec(ex.type, ex.spec), answer);
};

describe('jsSolutionView', () => {
  it.each(JS_FIXTURES.map((e) => [e.type, e.id]))(
    '%s: conforms to the shared schema and is not empty',
    (_type, id) => {
      const view = viewOf(id);
      expect(solutionViewSchema.safeParse(view).success).toBe(true);
      expect(view?.kind).not.toBe('none');
    },
  );

  it('names the bug line and its cause for find_bug_line', () => {
    expect(viewOf(EX.findBug)).toEqual({
      kind: 'text',
      text: '1번 줄이에요. 이유: total에 처음 값이 없다',
    });
  });

  it('assembles the parsons reference program', () => {
    expect(viewOf(EX.parsons)).toEqual({
      kind: 'files',
      files: [{ path: 'main.js', content: 'const name = "코코";\nconsole.log(name);\n' }],
    });
  });

  it('leaves the common choice types and unknown types to server-kit', () => {
    expect(viewOf(EX.mcqMulti)).toBeUndefined();
    expect(jsSolutionView('unknown_type', {})).toBeUndefined();
  });
});

describe('jsAnswerView', () => {
  it.each(JS_FIXTURES.filter((e) => WRONG[e.id] !== undefined).map((e) => [e.type, e.id]))(
    '%s: shows the wrong answer without answer-key text',
    (_type, id) => {
      const view = answerOf(id, WRONG[id]);
      expect(solutionViewSchema.safeParse(view).success).toBe(true);
      expect(view?.kind).not.toBe('none');
      for (const marker of ANSWER_MARKERS) expect(JSON.stringify(view)).not.toContain(marker);
    },
  );

  it('words the learner answer per type', () => {
    expect(answerOf(EX.findBug, WRONG[EX.findBug])).toMatchObject({
      kind: 'text',
      text: expect.stringMatching(/^3번 줄이라고 답했어요\. 이유: /) as string,
    });
    expect(answerOf(EX.predict, WRONG[EX.predict])).toEqual({ kind: 'console', lines: ['11'] });
    expect(answerOf(EX.fillText, WRONG[EX.fillText])).toEqual({
      kind: 'blanks',
      blanks: [{ id: 'b1', answer: ':' }],
    });
    expect(answerOf(EX.parsons, WRONG[EX.parsons])).toEqual({
      kind: 'files',
      files: [{ path: 'main.js', content: 'console.log(name);\nconst name = "코코";\n' }],
    });
    expect(answerOf(EX.parsons, CORRECT[EX.parsons])).toEqual(viewOf(EX.parsons));
  });

  it('falls back to none for an answer of another shape, undefined for other types', () => {
    expect(answerOf(EX.findBug, {})).toEqual({ kind: 'none' });
    expect(answerOf(EX.trueFalse, { value: true })).toBeUndefined();
    expect(jsAnswerView('unknown_type', {}, {})).toBeUndefined();
  });
});

describe('runSource', () => {
  const entry = (seq: number, text = 'x'): ConsoleEntry => ({
    seq,
    level: 'log',
    args: [{ t: 'string', v: text }],
    at: seq,
  });
  const run = (console: ConsoleEntry[]): RunResult => ({
    v: 1,
    type: 'result',
    runId: 'run-1',
    status: 'completed',
    durationMs: 1,
    console,
    consoleTruncated: false,
    droppedConsoleEntries: 0,
    errors: [],
    observations: [],
    pendingAtEnd: { timers: 0, intervals: 0 },
  });
  const source = runSourceFor(JS_LANGUAGE.runSource, 'web_task', {});
  if (source.kind !== 'client') throw new Error('the JavaScript app runs code in the browser');

  it('validates the untrusted run result with the runner contract', () => {
    expect(source.parse(run([entry(0)])).success).toBe(true);
    expect(source.parse({ v: 1, type: 'result' }).success).toBe(false);
    expect(source.parse(JSON.parse('{"__proto__":{}}')).success).toBe(false);
  });

  it('keeps the first 200 console entries', () => {
    const stored = storedRun(run(Array.from({ length: 250 }, (_, i) => entry(i))));
    expect(stored.truncated).toBe(true);
    expect((stored.result['console'] as unknown[]).length).toBe(200);
    expect(stored.result['consoleTruncated']).toBe(true);
  });

  it('drops the console when the result is over 64KB', () => {
    const stored = storedRun(
      run(Array.from({ length: 10 }, (_, i) => entry(i, 'y'.repeat(8_000)))),
    );
    expect(stored.truncated).toBe(true);
    expect(stored.result['console']).toEqual([]);
  });

  it('stores a small run as is and reports its status', () => {
    const small = run([entry(0)]);
    expect(storedRun(small)).toEqual({ v: 1, truncated: false, result: small });
    expect(source.statusOf({ ...small, status: 'timeout' })).toBe('timeout');
  });
});

describe('drafts', () => {
  const { isEditableExample } = JS_LANGUAGE.drafts;

  it('keeps drafts for runnable js, html and web examples unless marked not editable', () => {
    expect(isEditableExample({ id: 'a', lang: 'js' })).toBe(true);
    expect(isEditableExample({ id: 'a', lang: 'html' })).toBe(true);
    expect(isEditableExample({ id: 'a', lang: 'web' })).toBe(true);
    expect(isEditableExample({ id: 'a', lang: 'js', editable: false })).toBe(false);
    expect(isEditableExample({ id: 'a', lang: 'css' })).toBe(false);
  });

  it('keeps drafts for the code-writing exercise types', () => {
    expect(JS_LANGUAGE.drafts.exerciseTypes).toEqual(['implement_function', 'fix_bug', 'web_task']);
  });
});

describe('generatedVerificationNeedsRun (mock exam candidates, D-104)', () => {
  const needs = JS_LANGUAGE.generatedVerificationNeedsRun;
  if (!needs) throw new Error('generatedVerificationNeedsRun hook is missing');

  it('asks for execution verification for generated find_bug_line', () => {
    expect(needs('find_bug_line', {})).toBe(true);
  });

  it('keeps each type’s requiresRun for the other types', () => {
    expect(needs('predict_output', { code: 'console.log(1)', answerKind: 'console' })).toBe(true);
    expect(
      needs('predict_output', {
        code: 'console.log(1)',
        answerKind: 'console',
        expected: { kind: 'console', lines: ['1'] },
      }),
    ).toBe(false);
    expect(needs('fill_blank', { mode: 'code' })).toBe(true);
    expect(needs('fill_blank', { mode: 'text' })).toBe(false);
    expect(needs('implement_function', {})).toBe(true);
    expect(needs('fix_bug', {})).toBe(true);
    expect(needs('mcq_single', {})).toBe(false);
  });

  it('lists all runtime-generated types for the mock exam', () => {
    expect(JS_LANGUAGE.registry.implementedExerciseTypes()).toContain('find_bug_line');
  });
});
