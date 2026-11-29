import { attemptRequestSchema, createPracticeSetRequestSchema } from '@proginone/shared';
import { Hono } from 'hono';
import type { AttemptService } from '../../services/practice/attempt-service.ts';
import type { PracticeSetService } from '../../services/practice/practice-set-service.ts';
import type { PracticeReviewService } from '../../services/review/practice-review-service.ts';
import type { AppEnv } from '@proginone/server-kit/http/errors';
import { jsonBody, limitBody, rowIdParam } from '@proginone/server-kit/http/input';

/** `/practice-sets` (docs/design/system-architecture.md#api-규약). */
export function practiceSetRoutes(
  service: PracticeSetService,
  attempts: AttemptService,
  review: PracticeReviewService,
) {
  return new Hono<AppEnv>()
    .use(limitBody(64 * 1024))
    .post('/', async (c) => {
      const request = createPracticeSetRequestSchema.parse(await jsonBody(c));
      return c.json(service.create(request));
    })
    .get('/:id', (c) => c.json(service.get(rowIdParam(c.req.param('id')))))
    .get('/:id/review', (c) => c.json(review.get(rowIdParam(c.req.param('id')))))
    .post('/:id/items/:itemId/skip', (c) =>
      c.json(attempts.skip(rowIdParam(c.req.param('id')), rowIdParam(c.req.param('itemId')))),
    )
    .post('/:id/finish', (c) => c.json(attempts.finish(rowIdParam(c.req.param('id')))));
}

/** `/attempts`. Bodies carry learner code and a sandbox `RunResult` (≤ 1MB by contract). */
export function attemptRoutes(service: AttemptService) {
  return new Hono<AppEnv>().use(limitBody(3 * 1024 * 1024)).post('/', async (c) => {
    const request = attemptRequestSchema.parse(await jsonBody(c));
    return c.json(service.submit(request), 201);
  });
}
