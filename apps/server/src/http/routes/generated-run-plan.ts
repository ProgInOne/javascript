import type { UserDb } from '@proginone/learner-store/connection';
import { ensureLearner } from '@proginone/learner-store/learners';
import {
  getGeneratedExercise,
  type GeneratedExerciseRow,
} from '@proginone/learner-store/mock-exams';
import {
  buildFindBugRunPlan,
  buildPredictExpectationPlan,
  parseSpec,
  type FillBlankSpec,
  type FindBugLineSpec,
  type PredictOutputSpec,
} from '@proginone/exercise-kit';
import { parseRunResult, runPlanSchema } from '@proginone/run-contract';
import type { ContentAccess } from '@proginone/server-kit/content/access';
import { AppError, type AppEnv } from '@proginone/server-kit/http/errors';
import { contentIdParam, jsonBody, limitBody } from '@proginone/server-kit/http/input';
import { Hono } from 'hono';
import { z } from 'zod';
import { verifyGenerated } from '../../services/mock-exam/verify-generated.ts';

const VERIFY_CASES = ['predict', 'reference', 'baseline', 'buggy', 'fixed'] as const;

/** Which hidden verification run of a generated candidate is asked for (D-104). */
const generatedPlanRequestSchema = z.object({ case: z.enum(VERIFY_CASES) }).strict();

/** `POST /generated-exercises/:id/verify`: the sandbox runs of the hidden plans. */
const generatedVerifyRequestSchema = z
  .object({
    runs: z
      .array(z.object({ case: z.enum(VERIFY_CASES), result: z.unknown() }))
      .min(1)
      .max(10),
  })
  .strict();

interface FileSet {
  files: { path: string; content: string }[];
}

const fileSetOf = (spec: Record<string, unknown>, key: string): FileSet => {
  const value = spec[key];
  if (!value || typeof value !== 'object' || !Array.isArray((value as FileSet).files)) {
    throw new AppError('VALIDATION_FAILED', 400, `생성 문제에 ${key} 코드가 없습니다.`);
  }
  return value as FileSet;
};

/** The learner's own draft candidate; exam items (verified) never expose hidden answers here. */
function draftOf(userDb: UserDb, id: string): GeneratedExerciseRow {
  const learnerId = ensureLearner(userDb).id;
  const row = getGeneratedExercise(userDb.orm, learnerId, id);
  if (!row) {
    throw new AppError('NOT_FOUND', 404, '검증할 생성 문제를 찾을 수 없습니다.', {
      details: { id },
    });
  }
  if (row.status !== 'draft') {
    throw new AppError('MOCK_EXAM_NOT_VERIFYING', 409, '검증 중인 후보 문제가 아닙니다.', {
      details: { id, status: row.status },
    });
  }
  return row;
}

/**
 * `POST /generated-exercises/:id/run-plan` and `…/verify` (D-104, JavaScript app extension):
 * the hidden verification run plans of a draft generated candidate for the mock exam's
 * verification handshake (`job.verificationTasks`) and the verdict of the sandbox runs. Only
 * the learner's own drafts are served so an exam item's answers never leak; the common
 * `/exercises/:id/run-plan` serves graded problems instead.
 */
export function generatedRunPlanRoutes(content: ContentAccess, userDb: UserDb) {
  const registry = content.language.registry;
  return new Hono<AppEnv>()
    .post('/:id/run-plan', limitBody(64 * 1024), async (c) => {
      const id = contentIdParam(c.req.param('id'));
      const request = generatedPlanRequestSchema.parse(await jsonBody(c));
      const row = draftOf(userDb, id);
      const spec = registry.parseSpec(row.type, row.specJson) as Record<string, unknown>;
      let plan: unknown;
      switch (row.type) {
        case 'predict_output': {
          if (request.case !== 'predict') {
            throw new AppError(
              'VALIDATION_FAILED',
              400,
              'predict_output은 predict 계획만 만듭니다.',
            );
          }
          // The answer key is computed from the run; a stored one must not influence it.
          const { expected: _stored, ...raw } = spec;
          plan = buildPredictExpectationPlan(parseSpec('predict_output', raw) as PredictOutputSpec);
          break;
        }
        case 'implement_function':
        case 'fix_bug': {
          const answer =
            request.case === 'reference'
              ? fileSetOf(spec, 'solution')
              : request.case === 'baseline'
                ? fileSetOf(spec, row.type === 'implement_function' ? 'starter' : 'buggy')
                : null;
          if (answer === null) {
            throw new AppError(
              'VALIDATION_FAILED',
              400,
              `${row.type}은 reference·baseline 계획을 만듭니다.`,
            );
          }
          plan = registry.buildRunPlan({
            typeId: row.type,
            spec,
            answer,
            purpose: 'verification',
          });
          break;
        }
        case 'fill_blank': {
          const fill = spec as unknown as FillBlankSpec;
          if (fill.mode !== 'code') {
            throw new AppError(
              'VALIDATION_FAILED',
              400,
              '글자 모드 빈칸은 실행 검증을 하지 않습니다.',
            );
          }
          if (request.case !== 'reference' && request.case !== 'baseline') {
            throw new AppError(
              'VALIDATION_FAILED',
              400,
              'fill_blank는 reference·baseline 계획을 만듭니다.',
            );
          }
          const missing = fill.blanks.filter((b) => b.accept.length === 0).map((b) => b.id);
          if (missing.length > 0) {
            throw new AppError(
              'VALIDATION_FAILED',
              400,
              `코드 모드 빈칸에는 참조 정답(accept)이 하나 이상 필요합니다: ${missing.join(', ')}`,
            );
          }
          const answer = {
            blanks: Object.fromEntries(
              fill.blanks.map((b) => [
                b.id,
                request.case === 'reference' ? (b.accept[0] ?? '') : '',
              ]),
            ),
          };
          plan = registry.buildRunPlan({
            typeId: row.type,
            spec,
            answer,
            purpose: 'verification',
          });
          break;
        }
        case 'find_bug_line': {
          const bug = spec as unknown as FindBugLineSpec;
          if (request.case === 'buggy') plan = buildFindBugRunPlan(bug.code);
          else if (request.case === 'fixed') plan = buildFindBugRunPlan(bug.fixedCode);
          else {
            throw new AppError(
              'VALIDATION_FAILED',
              400,
              'find_bug_line은 buggy·fixed 계획을 만듭니다.',
            );
          }
          break;
        }
        default:
          throw new AppError(
            'VALIDATION_FAILED',
            400,
            '이 문제 유형은 실행 검증을 하지 않습니다.',
            {
              details: { type: row.type },
            },
          );
      }
      return c.json(runPlanSchema.parse(plan));
    })
    .post('/:id/verify', limitBody(4 * 1024 * 1024), async (c) => {
      const id = contentIdParam(c.req.param('id'));
      const request = generatedVerifyRequestSchema.parse(await jsonBody(c));
      const row = draftOf(userDb, id);
      const runs = request.runs.map((run) => {
        const parsed = parseRunResult(run.result);
        if (!parsed.success) {
          throw new AppError('VALIDATION_FAILED', 400, '실행 결과 형식이 올바르지 않습니다.', {
            details: { case: run.case, issues: parsed.error.slice(0, 500) },
          });
        }
        return { case: run.case, result: parsed.data };
      });
      return c.json(verifyGenerated(row.type, row.specJson, runs));
    });
}
