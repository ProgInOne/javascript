import {
  projectAttemptResponseSchema,
  projectViewSchema,
  tryAttemptResponseSchema,
  type ProjectAttemptRequest,
  type RunPlanRequest,
  type TryAttemptRequest,
} from '@proginone/shared';
import { runPlanSchema } from '@proginone/run-contract';
import { queryOptions } from '@tanstack/react-query';
import { api } from '@proginone/web-kit/api/client';

// This app's own API calls (D-101): the browser runner's run plan, "직접 써 보기" and projects.
// The common queries and mutations are in `@proginone/web-kit/api/queries`.

export const fetchRunPlan = (exerciseId: string, request: RunPlanRequest) =>
  api(`/exercises/${encodeURIComponent(exerciseId)}/run-plan`, {
    method: 'POST',
    body: request,
    schema: runPlanSchema,
  });

/** A lesson's "직접 써 보기" task (`<TryIt>`, D-091): graded for feedback only, nothing recorded. */
export const submitTryAttempt = (exerciseId: string, request: TryAttemptRequest) =>
  api(`/exercises/${encodeURIComponent(exerciseId)}/try-attempts`, {
    method: 'POST',
    body: request,
    schema: tryAttemptResponseSchema,
  });

// ── Project units (content-and-exercises.md#프로젝트-단원-kind-project) ──

export const projectQuery = (lessonId: string) =>
  queryOptions({
    queryKey: ['projects', lessonId],
    queryFn: ({ signal }) =>
      api(`/lessons/${encodeURIComponent(lessonId)}/project`, {
        schema: projectViewSchema,
        signal,
      }),
  });

/** `POST /lessons/:id/project/attempts`: a grading run of the project (no practice set). */
export const submitProjectAttempt = (lessonId: string, request: ProjectAttemptRequest) =>
  api(`/lessons/${encodeURIComponent(lessonId)}/project/attempts`, {
    method: 'POST',
    body: request,
    schema: projectAttemptResponseSchema,
  });
