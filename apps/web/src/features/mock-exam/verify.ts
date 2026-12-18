import type { RunPlan, RunResult } from '@proginone/run-contract';
import type { MockExamVerificationResult, MockExamVerificationTask } from '@proginone/shared';
import {
  fetchGeneratedRunPlan,
  verifyGeneratedRuns,
  type GeneratedVerificationCase,
} from './api.ts';

/**
 * Execution verification of one AI-generated candidate (D-104). The creation screen is open, so
 * its browser sandbox runs the hidden plans the app's `/generated-exercises/:id/run-plan` route
 * builds; the app's `/generated-exercises/:id/verify` route judges the runs, and the verdict goes
 * back to `POST /mock-exams/:id/verifications`.
 */
export async function verifyCandidate(
  task: MockExamVerificationTask,
  runHidden: (plan: RunPlan) => Promise<RunResult>,
): Promise<MockExamVerificationResult> {
  const { candidateId, type } = task;
  const runCase = async (step: GeneratedVerificationCase) => ({
    case: step,
    result: await runHidden(await fetchGeneratedRunPlan(candidateId, step)),
  });
  try {
    let runs: { case: GeneratedVerificationCase; result: RunResult }[];
    switch (type) {
      case 'predict_output': {
        runs = [];
        for (let i = 0; i < 3; i++) runs.push(await runCase('predict'));
        break;
      }
      case 'implement_function':
      case 'fix_bug':
      case 'fill_blank':
        runs = [await runCase('reference'), await runCase('baseline')];
        break;
      case 'find_bug_line':
        runs = [await runCase('buggy'), await runCase('fixed')];
        break;
      default:
        return { candidateId, status: 'fail', messages: ['실행할 코드가 없는 유형입니다'] };
    }
    const verdict = await verifyGeneratedRuns(candidateId, runs);
    return {
      candidateId,
      status: verdict.status,
      ...(verdict.expected === undefined ? {} : { expected: verdict.expected }),
      messages: verdict.messages.slice(0, 20),
    };
  } catch (error) {
    return {
      candidateId,
      status: 'fail',
      messages: [
        `실행 검증을 할 수 없습니다: ${error instanceof Error ? error.message : String(error)}`.slice(
          0,
          300,
        ),
      ],
    };
  }
}
