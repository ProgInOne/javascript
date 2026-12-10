import { type TutorCodeFiles, type TutorRunSummary } from '@proginone/shared';
import { consoleEntriesToLines, type RunResult } from '@proginone/run-contract';
import { tutorCodeFiles } from '@proginone/web-kit/practice/tutor-code';
import { codeFilesOfAnswer } from '../practice/code-files.ts';

// What the web app tells the tutor about the learner's work (@proginone/shared ai.ts). The
// request-sized `currentCode` comes from web-kit (`tutorCodeFiles`), which mirrors the limits of
// the request schema so a long answer never makes the request invalid.

/** Code answer files → `currentCode`. Null when there is nothing to send. */
export const codeFilesOf = (answer: unknown): TutorCodeFiles | null =>
  tutorCodeFiles(codeFilesOfAnswer(answer));

interface CheckLike {
  id: string;
  passed: boolean;
  visible: boolean;
  description?: string | undefined;
}

/**
 * The last run (and the visible checks that failed when it was graded) → `lastRunResult`:
 * status, the console tail, the first error.
 */
export function runSummaryOf(
  run: RunResult | null,
  checks: readonly CheckLike[] | null | undefined,
): TutorRunSummary | null {
  if (!run) return null;
  const lines = consoleEntriesToLines(run.console)
    .slice(-50)
    .map((l) => l.slice(0, 500));
  const error = run.errors[0];
  return {
    status: run.status.slice(0, 40),
    console: lines,
    error: error ? `${error.name}: ${error.message}`.slice(0, 2_000) : null,
    failedChecks: (checks ?? [])
      .filter((c) => c.visible && !c.passed)
      .slice(0, 20)
      .map((c) => ({ id: c.id.slice(0, 120), description: (c.description ?? c.id).slice(0, 500) })),
  };
}
