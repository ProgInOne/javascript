import { describe, expect, it } from 'vitest';
import { insertGeneratedExercise, insertGenerationJob } from '@proginone/learner-store/mock-exams';
import type { GeneratedExerciseStatus } from '@proginone/shared';
import { practiceApp, T0 } from '../../test/practice-app.ts';

const LEARNER = '01JD3Z8Q6V2K9M4T7R1X5W0BNC';

const shoutChecks = [{ kind: 'call', id: 'basic', args: ['hi'], expect: { equals: 'HI!' } }];

/** A learner-owned generated candidate in the given status. */
function draft(
  ctx: Awaited<ReturnType<typeof practiceApp>>,
  id: string,
  type: string,
  spec: Record<string, unknown>,
  status: GeneratedExerciseStatus = 'draft',
) {
  const now = new Date(T0);
  insertGenerationJob(ctx.userDb.orm, {
    id: `job-${id}`,
    learnerId: LEARNER,
    requestJson: { kind: 'mock_exam' },
    status: 'verifying',
    createdAt: now,
    finishedAt: null,
  });
  insertGeneratedExercise(
    ctx.userDb.orm,
    {
      id,
      learnerId: LEARNER,
      jobId: `job-${id}`,
      type,
      difficulty: 2,
      lessonId: '',
      prompt: '생성 문제',
      code: null,
      estimatedSeconds: 60,
      specJson: spec,
      publicSpecJson: {},
      leakFingerprintsJson: [],
      hintsJson: { v: 1, levels: ['a', 'b', 'c'] },
      explanation: '해설',
      conceptsJson: [],
      misconceptionIdsJson: [],
      status,
      verificationJson: {},
      dedupeSignature: `sig-${id}`,
      contentHash: `hash-${id}`,
      aiCallId: null,
      taskVersion: 1,
      baseVersion: 1,
      model: null,
      servedCount: 0,
      reportCount: 0,
      createdAt: now,
      statusChangedAt: now,
    },
    [],
  );
}

const plan = (json: unknown) =>
  json as { mode: string; purpose: string; files: { path: string; content: string }[] };

describe('POST /generated-exercises/:id/run-plan', () => {
  it('builds the hidden predict expectation plan from the full spec', async () => {
    const ctx = await practiceApp();
    draft(ctx, 'gen.predict', 'predict_output', {
      code: 'console.log(1 + 1);',
      answerKind: 'console',
    });
    const res = await ctx.call('POST', '/generated-exercises/gen.predict/run-plan', {
      case: 'predict',
    });
    expect(res.status).toBe(200);
    const p = plan(res.json);
    expect(p).toMatchObject({ mode: 'js-console', purpose: 'verification' });
    expect(p.files).toEqual([{ path: 'main.js', language: 'js', content: 'console.log(1 + 1);' }]);
  });

  it('builds reference and baseline plans for code types', async () => {
    const ctx = await practiceApp();
    draft(ctx, 'gen.impl', 'implement_function', {
      starter: { files: [{ path: 'main.js', content: 'function shout(s) {}' }] },
      entry: 'shout',
      solution: { files: [{ path: 'main.js', content: 'function shout(s) { return s; }' }] },
      checks: shoutChecks,
    });
    const reference = plan(
      (await ctx.call('POST', '/generated-exercises/gen.impl/run-plan', { case: 'reference' }))
        .json,
    );
    const baseline = plan(
      (await ctx.call('POST', '/generated-exercises/gen.impl/run-plan', { case: 'baseline' })).json,
    );
    expect(reference.purpose).toBe('verification');
    expect(baseline.purpose).toBe('verification');
    expect(reference.files[0]?.content).toContain('return s;');
    expect(baseline.files[0]?.content).toContain('function shout(s) {}');
  });

  it('fills a code-mode fill_blank blank with accept[0] for the reference plan', async () => {
    const ctx = await practiceApp();
    draft(ctx, 'gen.fill', 'fill_blank', {
      mode: 'code',
      template: 'function shout(s) {\n  return {{blank:b1}};\n}',
      entry: 'shout',
      blanks: [{ id: 'b1', accept: ['s.toUpperCase()'] }],
      checks: shoutChecks,
    });
    const reference = plan(
      (await ctx.call('POST', '/generated-exercises/gen.fill/run-plan', { case: 'reference' }))
        .json,
    );
    const baseline = plan(
      (await ctx.call('POST', '/generated-exercises/gen.fill/run-plan', { case: 'baseline' })).json,
    );
    expect(reference.files[0]?.content).toContain('return s.toUpperCase();');
    expect(baseline.files[0]?.content).not.toContain('s.toUpperCase()');
  });

  it('builds buggy and fixed plans for find_bug_line', async () => {
    const ctx = await practiceApp();
    draft(ctx, 'gen.bug', 'find_bug_line', {
      code: 'let total;\ntotal += 1;\nconsole.log(total);',
      bugLines: [1],
      symptom: 'NaN',
      symptomCheck: { console: ['NaN'] },
      fixedCode: 'let total = 0;\ntotal += 1;\nconsole.log(total);',
    });
    const buggy = plan(
      (await ctx.call('POST', '/generated-exercises/gen.bug/run-plan', { case: 'buggy' })).json,
    );
    const fixed = plan(
      (await ctx.call('POST', '/generated-exercises/gen.bug/run-plan', { case: 'fixed' })).json,
    );
    expect(buggy.files[0]?.content).toContain('let total;');
    expect(fixed.files[0]?.content).toContain('let total = 0;');
  });

  it('serves only the learner’s own drafts', async () => {
    const ctx = await practiceApp();
    draft(
      ctx,
      'gen.done',
      'predict_output',
      { code: 'console.log(1);', answerKind: 'console' },
      'auto_verified',
    );
    const verified = await ctx.call('POST', '/generated-exercises/gen.done/run-plan', {
      case: 'predict',
    });
    expect(verified.status).toBe(409);
    const missing = await ctx.call('POST', '/generated-exercises/gen.none/run-plan', {
      case: 'predict',
    });
    expect(missing.status).toBe(404);
  });

  it('refuses types that need no execution verification and text-mode fill_blank', async () => {
    const ctx = await practiceApp();
    draft(ctx, 'gen.mcq', 'mcq_single', {
      options: [
        { id: 'a', text: '가' },
        { id: 'b', text: '나' },
        { id: 'c', text: '다' },
      ],
      correct: 'a',
    });
    const mcq = await ctx.call('POST', '/generated-exercises/gen.mcq/run-plan', {
      case: 'predict',
    });
    expect(mcq.status).toBe(400);
    draft(ctx, 'gen.text', 'fill_blank', {
      mode: 'text',
      template: 'hello {{blank:b1}}',
      blanks: [{ id: 'b1', accept: ['world'] }],
    });
    const text = await ctx.call('POST', '/generated-exercises/gen.text/run-plan', {
      case: 'reference',
    });
    expect(text.status).toBe(400);
  });
});
