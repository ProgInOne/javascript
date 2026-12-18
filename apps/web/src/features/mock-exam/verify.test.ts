import type { RunPlan, RunResult } from '@proginone/run-contract';
import type { MockExamVerificationTask } from '@proginone/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifyCandidate } from './verify.ts';

const plan = (content = 'console.log(1 + 1);'): RunPlan => ({
  v: 1,
  mode: 'js-console',
  purpose: 'verification',
  files: [{ path: 'main.js', language: 'js', content }],
  entry: 'main.js',
  timers: 'real',
  checks: { v: 1, expose: [], steps: [] },
});

const result = (lines: string[]): RunResult => ({
  v: 1,
  type: 'result',
  runId: 'r1',
  status: 'completed',
  durationMs: 1,
  console: lines.map((line, i) => ({
    seq: i,
    level: 'log',
    args: [{ t: 'string', v: line }],
    at: i,
  })),
  consoleTruncated: false,
  droppedConsoleEntries: 0,
  errors: [],
  observations: [],
  pendingAtEnd: { timers: 0, intervals: 0 },
});

/** Serves run plans from the app's extension route for any candidate. */
function stubPlans(builder: (body: { case?: string }) => RunPlan = () => plan()) {
  vi.stubGlobal(
    'fetch',
    vi.fn((_input: string, init: RequestInit = {}) => {
      const body =
        typeof init.body === 'string' ? (JSON.parse(init.body) as { case?: string }) : {};
      return Promise.resolve(
        new Response(JSON.stringify(builder(body)), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    }),
  );
}

const task = (over: Partial<MockExamVerificationTask>): MockExamVerificationTask => ({
  candidateId: 'gen.c1',
  type: 'predict_output',
  difficulty: 2,
  spec: {},
  conceptIds: ['c1'],
  ...over,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('verifyCandidate', () => {
  it('derives the predict_output answer key from three identical runs', async () => {
    stubPlans();
    const outcome = await verifyCandidate(
      task({ spec: { code: 'console.log(1 + 1);', answerKind: 'console' } }),
      () => Promise.resolve(result(['2'])),
    );
    expect(outcome).toMatchObject({
      candidateId: 'gen.c1',
      status: 'pass',
      expected: { kind: 'console', lines: ['2'] },
    });
  });

  it('fails when predict_output runs disagree (determinism)', async () => {
    stubPlans();
    let call = 0;
    const outcome = await verifyCandidate(
      task({ spec: { code: 'console.log(Math.random());', answerKind: 'console' } }),
      () => Promise.resolve(result([String(++call)])),
    );
    expect(outcome.status).toBe('fail');
    expect(outcome.messages.join(' ')).toContain('서로 다릅니다');
  });

  it('fails a code-mode fill_blank whose blanks have no reference answer', async () => {
    stubPlans();
    const outcome = await verifyCandidate(
      task({
        type: 'fill_blank',
        spec: {
          mode: 'code',
          template: 'x = {{blank:b1}}',
          blanks: [{ id: 'b1', accept: [] }],
          checks: [{ kind: 'console', id: 'out', expect: { lines: ['x'] } }],
        },
      }),
      () => Promise.resolve(result([])),
    );
    expect(outcome.status).toBe('fail');
    expect(outcome.messages.join(' ')).toContain('accept');
  });

  it('verifies find_bug_line: the buggy code shows the symptom and the fixed code does not', async () => {
    stubPlans((body) => plan(body.case === 'buggy' ? 'buggy' : 'fixed'));
    const spec = {
      code: 'let total;\ntotal += 1;\nconsole.log(total);',
      bugLines: [1],
      symptom: 'NaN',
      symptomCheck: { console: ['NaN'] },
      fixedCode: 'let total = 0;\ntotal += 1;\nconsole.log(total);',
    };
    const runs = (p: RunPlan) =>
      Promise.resolve(result([p.files[0]?.content === 'buggy' ? 'NaN' : '1']));
    expect(await verifyCandidate(task({ type: 'find_bug_line', spec }), runs)).toMatchObject({
      status: 'pass',
    });
    const wrong = (p: RunPlan) =>
      Promise.resolve(result([p.files[0]?.content === 'buggy' ? '1' : '1']));
    expect((await verifyCandidate(task({ type: 'find_bug_line', spec }), wrong)).status).toBe(
      'fail',
    );
  });

  it('refuses types that need no execution verification', async () => {
    stubPlans();
    const outcome = await verifyCandidate(
      task({ type: 'mcq_single', spec: { options: [], correct: 'a' } }),
      () => Promise.resolve(result([])),
    );
    expect(outcome.status).toBe('fail');
  });
});
