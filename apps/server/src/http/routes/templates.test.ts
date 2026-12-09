import { exerciseViewSchema, type PracticeSetView } from '@proginone/shared';
import { describe, expect, it } from 'vitest';
import {
  TPL,
  TPL_CONCEPT,
  TPL_LESSON,
  TPL_MARKER,
  templateAnswer,
} from '../../test/content-fixture.ts';
import { MINUTE, practiceApp } from '../../test/practice-app.ts';
import { createSet, parsed, type Ctx } from '../../test/practice-flow.ts';

// Parametric template variants end to end over the HTTP API (FR-EX-08, FR-EX-14, D-056, D-057):
// variants are served from the verified pool, graded against the execution-derived key, recorded
// as `<template id>@<seed>`. Which variant a later set serves is server-kit's (core
// app/routes/templates.test.ts).

const lessonSet = (ctx: Ctx) => createSet(ctx, { kind: 'lesson', lessonId: TPL_LESSON });

async function answer(ctx: Ctx, item: { id: string; exerciseId: string }, correct = true) {
  ctx.clock.now += MINUTE;
  const right = templateAnswer(item.exerciseId);
  return ctx.call('POST', '/attempts', {
    practiceSetItemId: item.id,
    exerciseId: item.exerciseId,
    answer: { console: correct ? right : `${right}0` },
    confidence: 'sure',
    startedAt: ctx.clock.now - 40_000,
    activeMs: 30_000,
  });
}

const variantItems = (set: PracticeSetView) =>
  set.items.filter((i) => i.exerciseId.startsWith(`${TPL}@`));

describe('template variants', () => {
  it('serves a pooled variant without answer keys and 404s other seeds', async () => {
    const ctx = await practiceApp({ templates: true });
    const [first] = ctx.pool;
    if (!first) throw new Error('empty pool');
    const res = await ctx.call('GET', `/exercises/${first}`);
    expect(res.status).toBe(200);
    const view = exerciseViewSchema.parse(res.json);
    expect(view).toMatchObject({ id: first, type: 'predict_output', lessonId: TPL_LESSON });
    expect(view.publicSpec['code']).toMatch(/^console\.log\(\d \+ \d \* \d\);/);
    expect(view.publicSpec).not.toHaveProperty('expected');
    expect(view.publicSpec).not.toHaveProperty('misconceptionByAnswer');
    expect(res.text).not.toContain(TPL_MARKER);

    // A seed outside the verified pool was never run: not served.
    expect((await ctx.call('GET', `/exercises/${TPL}@1`)).status).toBe(404);
    expect((await ctx.call('GET', `/exercises/${TPL}@zz`)).status).toBe(404);
    expect((await ctx.call('GET', `/exercises/${TPL_LESSON}.t.gone@1`)).status).toBe(404);
  });

  it('grades a variant by its execution-derived key and records templateId@seed', async () => {
    const ctx = await practiceApp({ templates: true });
    const set = await lessonSet(ctx);
    const [item] = variantItems(set);
    if (!item) throw new Error('no variant item');
    expect(ctx.pool).toContain(item.exerciseId);
    expect(item.targetConcept?.id).toBe(TPL_CONCEPT);

    const right = parsed(await answer(ctx, item));
    expect(right.attempt.correct).toBe(true);

    const rows = ctx.userDb.sqlite
      .prepare(
        'SELECT exercise_id, exercise_origin, variant_group_key FROM attempts ORDER BY submitted_at',
      )
      .all();
    expect(rows).toEqual([
      { exercise_id: item.exerciseId, exercise_origin: 'template', variant_group_key: TPL },
    ]);
  });

  it('flags the misconception answer of a variant', async () => {
    const ctx = await practiceApp({ templates: true });
    const [item] = variantItems(await lessonSet(ctx));
    if (!item) throw new Error('no variant item');
    const code = exerciseViewSchema.parse(
      (await ctx.call('GET', `/exercises/${item.exerciseId}`)).json,
    ).publicSpec['code'] as string;
    const [a, b, c] = (code.match(/\d+/g) ?? []).map(Number);
    ctx.clock.now += MINUTE;
    const res = parsed(
      await ctx.call('POST', '/attempts', {
        practiceSetItemId: item.id,
        exerciseId: item.exerciseId,
        answer: { console: String(((a ?? 0) + (b ?? 0)) * (c ?? 0)) },
        startedAt: ctx.clock.now - 40_000,
        activeMs: 30_000,
      }),
    );
    expect(res.attempt.correct).toBe(false);
    expect(res.grade.misconceptions.map((m) => m.id)).toEqual(['js.mc.log-is-return']);
  });
});
