import { describe, expect, it } from 'vitest';
import { EX, PROJECT_EXERCISE } from '../../test/content-fixture.ts';
import { count, practiceApp } from '../../test/practice-app.ts';
import { errorCode, LESSON, type Ctx } from '../../test/practice-flow.ts';

// Server-side code drafts (FR-CODE-06, NFR-04; data-model.md#code_drafts): which exercises and
// lesson examples of this app take one. Saving, stale edits, limits and backups are server-kit's
// (core app/routes/drafts.test.ts).

const files = (content: string) => [{ path: 'main.js', content }];
const ITEM = '01JD3Z8Q6V2K9M4T7R1X5W0BND';

const put = (ctx: Ctx, exerciseId: string, body: object) =>
  ctx.call('PUT', `/code-drafts/exercises/${exerciseId}`, body);
describe('exercise drafts', () => {
  it('accepts code exercises only, and project exercises too', async () => {
    const ctx = await practiceApp();
    for (const id of [EX.fixBug, EX.web, PROJECT_EXERCISE]) {
      const res = await put(ctx, id, {
        files: [{ path: 'index.html', content: '<p>x</p>' }],
        updatedAt: 1,
      });
      expect(res.status).toBe(200);
    }
    const mcq = await put(ctx, EX.mcq, { files: files('x'), updatedAt: 1 });
    expect(mcq.status).toBe(400);
    expect(errorCode(mcq.json)).toBe('VALIDATION_FAILED');
    const unknown = await put(ctx, 'js-basics.start.first-program.nope', {
      files: files('x'),
      updatedAt: 1,
    });
    expect(unknown.status).toBe(404);
    expect((await ctx.call('GET', '/code-drafts/exercises/..%2Fx')).status).toBe(404);
  });
});

describe('lesson example drafts', () => {
  const putExample = (ctx: Ctx, exampleId: string, body: object, lessonId = LESSON) =>
    ctx.call('PUT', `/lessons/${lessonId}/example-drafts/${exampleId}`, body);

  it('refuses examples that are not editable or do not exist', async () => {
    const ctx = await practiceApp();
    for (const id of ['fixed', 'style', 'missing']) {
      const res = await putExample(ctx, id, { files: files('x'), updatedAt: 1 });
      expect(res.status, id).toBe(404);
    }
    expect((await putExample(ctx, 'Bad_Id', { files: files('x'), updatedAt: 1 })).status).toBe(404);
    expect(
      (await putExample(ctx, 'hello', { files: files('x'), updatedAt: 1 }, 'js-basics.start.nope'))
        .status,
    ).toBe(404);
    expect(
      (await putExample(ctx, 'hello', { files: files('x'), updatedAt: 1, practiceSetItemId: ITEM }))
        .status,
    ).toBe(400);
    expect(count(ctx, 'code_drafts')).toBe(0);
  });
});
