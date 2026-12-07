import type { PreviewStatus, RenderableExercise } from '@proginone/exercise-kit-ui';
import type { RunResult } from '@proginone/run-contract';
import type { ItemRuntime, ItemRuntimeInput } from '@proginone/web-kit/language';
import { useEffect, useRef, useState } from 'react';
import { fetchRunPlan } from '../../api/queries.ts';
import { examplePlan, statusMessage } from '../runner/plans.ts';
import { codeFilesOf, runSummaryOf } from '../tutor/context.ts';
import { CODE_TYPES } from './types.ts';
import { useExerciseRunner } from './useExerciseRunner.ts';

/**
 * `run.useItemRuntime` of the JS language kit (D-101, third extraction 3b-3): the browser runs the
 * learner's code (packages/runner, loaded with the first item that runs). The shared practice
 * item asks it for the run button and result, the grading run before a submission, the web task
 * preview and the predict-output "실제로 실행", and what the tutor may see.
 */
export function useJsItemRuntime(input: ItemRuntimeInput): ItemRuntime {
  const { view, answer, graded, submitting, onError, clearError } = input;
  const exercise = input.exercise as RenderableExercise;
  const isCode = CODE_TYPES.has(exercise.typeId);
  const isWeb = exercise.typeId === 'web_task';
  const canRun = view.requiresRun && isCode;
  const runner = useExerciseRunner();
  const [running, setRunning] = useState(false);
  const [run, setRun] = useState<RunResult | null>(null);
  const [previewStatus, setPreviewStatus] = useState<PreviewStatus>('idle');
  const [actual, setActual] = useState<RunResult | null>(null);

  // What the tutor sees: read when a question or AI hint is sent.
  const work = useRef({ answer, run });
  useEffect(() => {
    work.current = { answer, run };
  });

  const runInteractive = async () => {
    if (!view.requiresRun || running) return;
    setRunning(true);
    clearError();
    if (isWeb) setPreviewStatus('loading');
    try {
      const plan = await fetchRunPlan(view.id, { answer, purpose: 'interactive' });
      const res = isWeb ? await runner.preview(plan) : await runner.hidden(plan);
      setRun(res);
      if (isWeb) setPreviewStatus(res.status === 'crashed' ? 'error' : 'ready');
    } catch (e) {
      onError(e);
      if (isWeb) setPreviewStatus('error');
    } finally {
      setRunning(false);
    }
  };

  // predict_output: after grading, run the snippet to compare with the prediction.
  const runActual =
    exercise.typeId === 'predict_output' && exercise.spec.lang === 'js'
      ? async () => {
          setRunning(true);
          try {
            setActual(await runner.hidden(examplePlan('js', exercise.spec.code)));
          } catch (e) {
            onError(e);
          } finally {
            setRunning(false);
          }
        }
      : undefined;

  return {
    rendererProps: {
      ...(canRun
        ? {
            onRun: () => void runInteractive(),
            onStop: runner.abort,
            running: running || submitting,
            run,
          }
        : {}),
      ...(graded && runActual ? { onRunActual: () => void runActual(), actual } : {}),
      ...(isWeb
        ? {
            preview: {
              mountRef: runner.previewMount,
              status: previewStatus,
              onRefresh: () => void runInteractive(),
              ...(runner.previewNotice === null ? {} : { notice: runner.previewNotice }),
              documentTitle: runner.previewTitle,
            },
          }
        : {}),
    },
    // The grading run: the server checks the result the browser sends with the answer.
    beforeSubmit: async (submitted) => {
      if (!view.requiresRun) return {};
      const plan = await fetchRunPlan(view.id, { answer: submitted, purpose: 'grading' });
      const runResult = await runner.hidden(plan);
      setRun(runResult);
      return { runResult };
    },
    // A graded web task shows its page again (the grading run is hidden).
    afterGraded: () => {
      if (isWeb) void runInteractive();
    },
    reset: () => {
      setActual(null);
    },
    note: isCode && run ? statusMessage(run) : null,
    onRunShortcut: canRun ? () => void runInteractive() : undefined,
    tutor: {
      code: () => (isCode ? codeFilesOf(work.current.answer) : null),
      run: (checks) => runSummaryOf(work.current.run, checks),
      hasRun: run !== null,
    },
  };
}
