import { runPlanSchema, type RunResult } from '@proginone/run-contract';
import {
  mockExamAttemptResponseSchema,
  mockExamAvailabilitySchema,
  mockExamListSchema,
  mockExamSchema,
  type MockExamAttemptRequest,
  type MockExamCreateRequest,
  type MockExamVerificationRequest,
} from '@proginone/shared';
import { api } from '@proginone/web-kit/api/client';
import { queryOptions } from '@tanstack/react-query';
import { z } from 'zod';

// AI-generated mock exams (D-104, docs/design/ai-system.md#ai-생성-모의고사-d-104).

const examPath = (id: string) => `/mock-exams/${encodeURIComponent(id)}`;

/** The start gate: AI connection, usage window and an exam already under way. */
export const mockExamAvailabilityQuery = queryOptions({
  queryKey: ['mock-exams', 'availability'],
  queryFn: ({ signal }) =>
    api('/mock-exams/availability', { schema: mockExamAvailabilitySchema, signal }),
  // Usage moves while the app runs (also outside it): keep the start gate close to real time.
  refetchInterval: 30_000,
  refetchOnWindowFocus: true,
});

export const mockExamListQuery = queryOptions({
  queryKey: ['mock-exams', 'list'],
  queryFn: ({ signal }) => api('/mock-exams', { schema: mockExamListSchema, signal }),
});

export const mockExamQuery = (id: string) =>
  queryOptions({
    queryKey: ['mock-exams', 'exam', id],
    queryFn: ({ signal }) => api(examPath(id), { schema: mockExamSchema, signal }),
  });

export const createMockExam = (request: MockExamCreateRequest) =>
  api('/mock-exams', { method: 'POST', body: request, schema: mockExamSchema });

export const startMockExam = (id: string) =>
  api(`${examPath(id)}/start`, { method: 'POST', body: {}, schema: mockExamSchema });

export const submitMockExamItem = (
  examId: string,
  itemId: string,
  request: MockExamAttemptRequest,
) =>
  api(`${examPath(examId)}/items/${encodeURIComponent(itemId)}/attempts`, {
    method: 'POST',
    body: request,
    schema: mockExamAttemptResponseSchema,
  });

export const finishMockExam = (id: string) =>
  api(`${examPath(id)}/submit`, { method: 'POST', body: {}, schema: mockExamSchema });

export const abandonMockExam = (id: string) =>
  api(`${examPath(id)}/abandon`, { method: 'POST', body: {}, schema: mockExamSchema });

export const submitMockExamVerifications = (id: string, request: MockExamVerificationRequest) =>
  api(`${examPath(id)}/verifications`, {
    method: 'POST',
    body: request,
    schema: mockExamSchema,
  });

/** Which hidden run of a draft generated candidate the sandbox executes for verification. */
export type GeneratedVerificationCase = 'predict' | 'reference' | 'baseline' | 'buggy' | 'fixed';

/** The app's extension route (D-104): hidden verification plan of a draft generated candidate. */
export const fetchGeneratedRunPlan = (candidateId: string, step: GeneratedVerificationCase) =>
  api(`/generated-exercises/${encodeURIComponent(candidateId)}/run-plan`, {
    method: 'POST',
    body: { case: step },
    schema: runPlanSchema,
  });

const generatedVerdictSchema = z.object({
  status: z.enum(['pass', 'fail']),
  expected: z.unknown().optional(),
  messages: z.array(z.string()),
});

/** The verdict of the sandbox runs of a draft candidate's hidden verification plans. */
export const verifyGeneratedRuns = (
  candidateId: string,
  runs: readonly { case: GeneratedVerificationCase; result: RunResult }[],
) =>
  api(`/generated-exercises/${encodeURIComponent(candidateId)}/verify`, {
    method: 'POST',
    body: { runs },
    schema: generatedVerdictSchema,
  });
