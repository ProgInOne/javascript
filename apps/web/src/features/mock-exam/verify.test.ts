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

interface Call {
  path: string;
  body: { case?: string; runs?: { case: string; result: RunResult }[] };
}

/** Serves hidden plans and the verdict for any candidate. */
function stubExtension(verdict: unknown = { status: 'pass', messages: ['ok'] }) {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((input: string, init: RequestInit = {}) => {
      const path = input.replace(/^\/api\/v1/, '');
      const body =
        typeof init.body === 'string'
          ? (JSON.parse(init.body) as Call['body'])
          : ({} as Call['body']);
      calls.push({ path, body });
      const response = path.endsWith('/verify') ? verdict : plan();
      return Promise.resolve(
        new Response(JSON.stringify(response), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    }),
  );
  return calls;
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
  it('runs the hidden predict plan three times and returns the server verdict', async () => {
    const expected = { kind: 'console', lines: ['2'] };
    const calls = stubExtension({ status: 'pass', expected, messages: ['기대값 콘솔 1줄: 2'] });
    const runs: RunPlan[] = [];
    const outcome = await verifyCandidate(task({}), (p) => {
      runs.push(p);
      return Promise.resolve(result(['2']));
    });
    expect(runs).toHaveLength(3);
    expect(calls.filter((c) => c.path.endsWith('/run-plan'))).toEqual([
      { path: '/generated-exercises/gen.c1/run-plan', body: { case: 'predict' } },
      { path: '/generated-exercises/gen.c1/run-plan', body: { case: 'predict' } },
      { path: '/generated-exercises/gen.c1/run-plan', body: { case: 'predict' } },
    ]);
    const verify = calls.find((c) => c.path === '/generated-exercises/gen.c1/verify');
    expect(verify?.body.runs?.map((r) => r.case)).toEqual(['predict', 'predict', 'predict']);
    expect(outcome).toEqual({
      candidateId: 'gen.c1',
      status: 'pass',
      expected,
      messages: ['기대값 콘솔 1줄: 2'],
    });
  });

  it('runs reference and baseline plans for code types', async () => {
    const calls = stubExtension({
      status: 'fail',
      messages: ['참조 정답이 체크를 통과하지 못합니다'],
    });
    const outcome = await verifyCandidate(
      task({ type: 'implement_function', spec: { starter: {}, solution: {}, checks: [] } }),
      () => Promise.resolve(result([])),
    );
    const verify = calls.find((c) => c.path.endsWith('/verify'));
    expect(verify?.body.runs?.map((r) => r.case)).toEqual(['reference', 'baseline']);
    expect(outcome).toMatchObject({
      status: 'fail',
      messages: ['참조 정답이 체크를 통과하지 못합니다'],
    });
  });

  it('runs buggy and fixed plans for find_bug_line', async () => {
    const calls = stubExtension({ status: 'pass', messages: ['ok'] });
    await verifyCandidate(task({ type: 'find_bug_line', spec: { code: '', fixedCode: '' } }), () =>
      Promise.resolve(result(['NaN'])),
    );
    const verify = calls.find((c) => c.path.endsWith('/verify'));
    expect(verify?.body.runs?.map((r) => r.case)).toEqual(['buggy', 'fixed']);
  });

  it('fails types that need no execution verification without calling the server', async () => {
    const calls = stubExtension();
    const outcome = await verifyCandidate(
      task({ type: 'mcq_single', spec: { options: [], correct: 'a' } }),
      () => Promise.resolve(result([])),
    );
    expect(outcome.status).toBe('fail');
    expect(calls).toEqual([]);
  });

  it('turns a runner or server failure into a fail verdict', async () => {
    stubExtension();
    const outcome = await verifyCandidate(task({}), () => Promise.reject(new Error('runner gone')));
    expect(outcome.status).toBe('fail');
    expect(outcome.messages.join(' ')).toContain('runner gone');
  });
});
