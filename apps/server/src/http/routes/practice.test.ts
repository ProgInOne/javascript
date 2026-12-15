import { tryAttemptResponseSchema, type AttemptResponse } from '@proginone/shared';
import { describe, expect, it } from 'vitest';
import { CORRECT, runFor, WRONG } from '../../test/answers.ts';
import { BLOCK, EX, FIXTURE_EXERCISES } from '../../test/content-fixture.ts';
import { count, practiceApp, T0 } from '../../test/practice-app.ts';
import { errorCode, lessonSet, parsed, submit } from '../../test/practice-flow.ts';

/** Every fixture exercise is in the lesson set; one attempt each. */
const N = FIXTURE_EXERCISES.length;
const TYPES = new Set(FIXTURE_EXERCISES.map((e) => e.type)).size;

describe('POST /attempts', () => {
  it('grades every type end to end, applies the engine and completes the set', async () => {
    const ctx = await practiceApp();
    const set = await lessonSet(ctx);
    let last: AttemptResponse | undefined;
    for (const item of set.items) {
      const res = await submit(ctx, item);
      for (const marker of ['SOLUTION-MARK', 'QUIET!', 'HIDDEN-MARK']) {
        expect(res.text).not.toContain(marker);
      }
      last = parsed(res);
      expect(last.attempt).toMatchObject({
        outcome: 'correct',
        correct: true,
        engineApplied: true,
      });
      expect(last.item).toEqual({ id: item.id, status: 'answered', attempts: 1 });
      const change = last.masteryChanges.find((m) => m.conceptId === 'js.basics.statement');
      expect(change?.scoreAfter).toBeGreaterThan(change?.scoreBefore ?? 100);
    }
    expect(last?.set.status).toBe('completed');
    expect(last?.set.progress).toEqual({ total: N, answered: N, skipped: 0, pending: 0 });
    expect(last?.set.nextItemId).toBeNull();
    const result = last?.set.result;
    expect(result).toMatchObject({ total: N, answered: N, correct: N });
    expect(result?.pass?.checks.allAnswered).toBe(true);
    expect(result?.pass?.checks.minDistinctTypes.actual).toBe(TYPES);
    expect(result?.pass?.passed).toBe(true);

    // Engine effects are persisted.
    const mastery = ctx.userDb.sqlite
      .prepare('SELECT concept_id, stage, score FROM concept_mastery ORDER BY concept_id')
      .all() as { concept_id: string; stage: string; score: number }[];
    expect(mastery.map((m) => m.concept_id)).toEqual(['js.basics.comment', 'js.basics.statement']);
    expect(mastery[1]?.score).toBeGreaterThanOrEqual(50);
    expect(count(ctx, 'attempts')).toBe(N);
    expect(count(ctx, 'submissions')).toBe(N);
    expect(count(ctx, 'exercise_snapshots')).toBe(N);
    expect(
      ctx.userDb.sqlite
        .prepare("SELECT COUNT(*) AS n FROM mastery_evidence WHERE kind = 'attempt'")
        .get(),
    ).toEqual({ n: N + 1 }); // one primary per exercise + 1 secondary tag
    // FSRS: the card is created when the set's pending ratings are applied.
    expect(ctx.userDb.sqlite.prepare('SELECT concept_id, reps FROM concept_memory').all()).toEqual([
      { concept_id: 'js.basics.statement', reps: 1 },
    ]);
    expect(count(ctx, 'review_logs')).toBe(1);
    expect(
      ctx.userDb.sqlite
        .prepare('SELECT COUNT(*) AS n FROM pending_ratings WHERE flushed_at IS NULL')
        .get(),
    ).toEqual({ n: 0 });
    expect(
      ctx.userDb.sqlite.prepare('SELECT status, practice_set_id FROM lesson_progress').get(),
    ).toEqual({
      status: 'completed',
      practice_set_id: null,
    });
    expect(
      ctx.userDb.sqlite
        .prepare(
          'SELECT date, attempts_count, correct_count, lessons_completed FROM daily_activity',
        )
        .all(),
    ).toEqual([{ date: '2026-11-14', attempts_count: N, correct_count: N, lessons_completed: 1 }]);

    // A finished set is closed; asking again builds the next one.
    const closed = await submit(ctx, set.items[0] ?? { id: '', exerciseId: '' });
    expect(closed.status).toBe(409);
    expect(errorCode(closed.json)).toBe('PRACTICE_SET_CLOSED');
    expect((await lessonSet(ctx)).id).not.toBe(set.id);
  });

  it('reports wrong answers with misconception titles and never leaks hidden checks', async () => {
    const ctx = await practiceApp();
    const set = await lessonSet(ctx);
    const mcq = set.items.find((i) => i.exerciseId === EX.mcq);
    const impl = set.items.find((i) => i.exerciseId === EX.implement);
    if (!mcq || !impl) throw new Error('fixture set misses items');

    const wrong = parsed(await submit(ctx, mcq, { correct: false }));
    expect(wrong.attempt.outcome).toBe('incorrect');
    expect(wrong.grade.misconceptions).toEqual([
      { id: 'js.mc.log-is-return', title: 'console.log를 반환으로 생각함' },
    ]);
    const res = await submit(ctx, impl, { correct: false });
    const failed = parsed(res);
    expect(failed.attempt.outcome).toBe('incorrect');
    const hidden = failed.grade.checkResults?.find((c) => c.id === 'hidden');
    expect(hidden).toMatchObject({ passed: false, visible: false });
    expect(hidden?.detail).toBeUndefined();
    expect(res.text).not.toContain('QUIET!');

    // A retry on the same item counts as the second attempt in the item.
    const retry = parsed(await submit(ctx, mcq));
    expect(retry.attempt).toMatchObject({ attemptInItem: 2, attemptNo: 2, correct: true });
    expect(retry.item.attempts).toBe(2);
    expect(retry.grade.explanation).toBe(`${EX.mcq} 해설`);

    // A correct retry weakens only the mastery weight (W_retry 0.7); its credit (W_try) stays.
    const rows = ctx.userDb.sqlite
      .prepare("SELECT breakdown_json FROM mastery_evidence WHERE kind = 'attempt'")
      .all() as { breakdown_json: string }[];
    const retryBreakdown = rows
      .map(
        (row) =>
          JSON.parse(row.breakdown_json) as {
            factors: Record<string, { value: number; why: string }>;
            weight: number;
            fact: { credit: number };
          },
      )
      .find((b) => b.factors['retry']?.why === 'retry 2');
    expect(retryBreakdown?.factors['retry']).toEqual({ value: 0.7, why: 'retry 2' });
    expect(retryBreakdown?.factors['try']).toEqual({ value: 0.7, why: 'attempt 2' });
    expect(retryBreakdown?.fact.credit).toBeCloseTo(0.7);
    const product = Object.values(retryBreakdown?.factors ?? {}).reduce((p, f) => p * f.value, 1);
    expect(retryBreakdown?.weight).toBeCloseTo(product);
  });

  it('stores crashed runs without applying the engine', async () => {
    const ctx = await practiceApp();
    const set = await lessonSet(ctx);
    const item = set.items.find((i) => i.exerciseId === EX.implement);
    if (!item) throw new Error('fixture set misses implement_function');
    const res = parsed(await submit(ctx, item, { status: 'crashed' }));
    expect(res.attempt).toMatchObject({ outcome: 'error', engineApplied: false, attemptInItem: 0 });
    expect(res.masteryChanges).toEqual([]);
    expect(res.item).toEqual({ id: item.id, status: 'pending', attempts: 0 });
    expect(ctx.userDb.sqlite.prepare('SELECT engine_applied, outcome FROM attempts').get()).toEqual(
      {
        engine_applied: 0,
        outcome: 'error',
      },
    );
    const stored = ctx.userDb.sqlite.prepare('SELECT run_result_json FROM submissions').get() as {
      run_result_json: string;
    };
    expect(JSON.parse(stored.run_result_json)).toMatchObject({
      v: 1,
      result: { status: 'crashed' },
    });
    for (const table of [
      'concept_mastery',
      'mastery_evidence',
      'pending_ratings',
      'daily_activity',
    ]) {
      expect(count(ctx, table)).toBe(0);
    }
  });

  it('validates the request against the item and the exercise type', async () => {
    const ctx = await practiceApp();
    const set = await lessonSet(ctx);
    const impl = set.items.find((i) => i.exerciseId === EX.implement);
    const mcq = set.items.find((i) => i.exerciseId === EX.mcq);
    if (!impl || !mcq) throw new Error('fixture set misses items');

    const mismatch = await submit(ctx, mcq, { body: { exerciseId: EX.predict } });
    expect(mismatch.status).toBe(400);
    expect(errorCode(mismatch.json)).toBe('PRACTICE_ITEM_MISMATCH');
    const noRun = await ctx.call('POST', '/attempts', {
      practiceSetItemId: impl.id,
      exerciseId: impl.exerciseId,
      answer: CORRECT[EX.implement],
      startedAt: T0,
      activeMs: 1000,
    });
    expect(noRun.status).toBe(400);
    expect(errorCode(noRun.json)).toBe('EXERCISE_RUN_REQUIRED');
    const badRun = await submit(ctx, impl, { body: { runResult: { v: 1, type: 'result' } } });
    expect(badRun.status).toBe(400);
    expect(errorCode(badRun.json)).toBe('VALIDATION_RUN_RESULT_INVALID');
    const badAnswer = await submit(ctx, mcq, { body: { answer: { optionId: 7 } } });
    expect(badAnswer.status).toBe(400);
    expect(errorCode(badAnswer.json)).toBe('VALIDATION_ANSWER_INVALID');
    const unknownItem = await submit(ctx, { id: '01JD3Z8Q6V2K9M4T7R1X5W0BNC', exerciseId: EX.mcq });
    expect(unknownItem.status).toBe(404);
    expect(count(ctx, 'attempts')).toBe(0);
  });
});

describe('POST /exercises/:id/try-attempts (D-091)', () => {
  /** Checks a try task the way the lesson does: grading plan → sandbox → try attempt. */
  async function tryIt(ctx: Awaited<ReturnType<typeof practiceApp>>, id: string, correct: boolean) {
    const answer = (correct ? CORRECT : WRONG)[EX.implement];
    const plan = await ctx.call('POST', `/exercises/${id}/run-plan`, {
      answer,
      purpose: 'grading',
    });
    expect(plan.status).toBe(200);
    return ctx.call('POST', `/exercises/${id}/try-attempts`, {
      answer,
      runResult: runFor(plan.json, { correct }),
    });
  }

  it('grades the run for feedback and records nothing', async () => {
    const ctx = await practiceApp();
    const wrong = await tryIt(ctx, BLOCK.tryShout, false);
    expect(wrong.status).toBe(200);
    const miss = tryAttemptResponseSchema.parse(wrong.json);
    expect(miss.attempt.correct).toBe(false);
    expect(miss.grade.checkResults?.some((c) => !c.passed)).toBe(true);

    const right = tryAttemptResponseSchema.parse((await tryIt(ctx, BLOCK.tryShout, true)).json);
    expect(right.attempt).toEqual({ outcome: 'correct', score: 1, correct: true });
    expect(right.grade.explanation).toBe(`${BLOCK.tryShout} 해설`);
    // Answer keys never come back.
    expect(JSON.stringify(right)).not.toContain('SOLUTION-MARK');

    for (const table of [
      'attempts',
      'submissions',
      'exercise_snapshots',
      'concept_mastery',
      'mastery_evidence',
      'misconception_observations',
      'pending_ratings',
      'daily_activity',
    ])
      expect(count(ctx, table), table).toBe(0);
  });

  it('checks only usage: try tasks and needs a valid run result', async () => {
    const ctx = await practiceApp();
    const practice = await tryIt(ctx, EX.implement, true);
    expect(practice.status).toBe(409);
    expect(errorCode(practice.json)).toBe('EXERCISE_USAGE_MISMATCH');
    const check = await ctx.call('POST', `/exercises/${BLOCK.checkMcq}/try-attempts`, {
      answer: { optionId: 'b' },
      runResult: {},
    });
    expect(errorCode(check.json)).toBe('EXERCISE_USAGE_MISMATCH');
    const badRun = await ctx.call('POST', `/exercises/${BLOCK.tryShout}/try-attempts`, {
      answer: CORRECT[EX.implement],
      runResult: { v: 1, type: 'result' },
    });
    expect(errorCode(badRun.json)).toBe('VALIDATION_RUN_RESULT_INVALID');
    // The browser runs the code (D-100 `client`): a check without the run is refused.
    const noRun = await ctx.call('POST', `/exercises/${BLOCK.tryShout}/try-attempts`, {
      answer: CORRECT[EX.implement],
    });
    expect(noRun.status).toBe(400);
    expect(errorCode(noRun.json)).toBe('EXERCISE_RUN_REQUIRED');
    const missing = await ctx.call('POST', '/exercises/a.b.c.nope/try-attempts', {
      answer: {},
      runResult: {},
    });
    expect(missing.status).toBe(404);
  });
});
