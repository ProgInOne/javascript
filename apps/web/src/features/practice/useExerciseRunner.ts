import type { RunnerHost } from '@proginone/runner';
import type { RunPlan, RunResult } from '@proginone/run-contract';
import { useCallback, useEffect, useRef, useState } from 'react';
import type * as RunnerModule from '../runner/runner.ts';

// The runner (packages/runner) loads with the first screen that can run code, not with the app:
// the practice item's runtime (`useJsItemRuntime`) is part of the language kit at the app root
// (D-101, third extraction 3b-3).
let runnerModule: typeof RunnerModule | null = null;
let loading: Promise<typeof RunnerModule> | null = null;
function loadRunner(): Promise<typeof RunnerModule> {
  loading ??= import('../runner/runner.ts').then((m) => {
    runnerModule = m;
    return m;
  });
  return loading;
}

/**
 * Runner hosts for one exercise: the shared hidden host for console runs and grading (layout is
 * kept, so DOM/CSS checks work), and a visible host mounted into the PreviewFrame for web tasks.
 */
export function useExerciseRunner() {
  const previewMount = useRef<HTMLDivElement | null>(null);
  const previewHost = useRef<RunnerHost | null>(null);
  /** Notice about the current preview document (cleared by the next preview run). */
  const [previewNotice, setPreviewNotice] = useState<string | null>(null);
  /** Title of the preview document for the tab bar (D-082); `null` before a document reports. */
  const [previewTitle, setPreviewTitle] = useState<string | null>(null);
  useEffect(
    () => () => {
      previewHost.current?.dispose();
      previewHost.current = null;
    },
    [],
  );
  useEffect(() => {
    let live = true;
    let cancel: () => void = () => undefined;
    void loadRunner().then((m) => {
      if (live) cancel = m.warmRunner();
    });
    return () => {
      live = false;
      cancel();
    };
  }, []);
  const hidden = useCallback(
    async (plan: RunPlan): Promise<RunResult> => (await loadRunner()).consoleRunner().run(plan),
    [],
  );
  /** Runs a `dom` plan as `preview`, so the document stays on screen after the run. */
  const preview = useCallback(async (plan: RunPlan): Promise<RunResult> => {
    const m = await loadRunner();
    const mount = previewMount.current;
    if (!mount) return m.consoleRunner().run(plan);
    setPreviewNotice(null);
    // The title stays until the new document reports its own (always, once it has parsed), so
    // the tab bar does not flicker on every run.
    previewHost.current ??= m.previewRunner(mount, {
      onNotice: setPreviewNotice,
      onTitle: setPreviewTitle,
    });
    return previewHost.current.run(plan.mode === 'dom' ? { ...plan, mode: 'preview' } : plan);
  }, []);
  const abort = useCallback(() => {
    // Nothing runs before the runner has loaded.
    runnerModule?.consoleRunner().abort();
    previewHost.current?.abort();
  }, []);
  return { previewMount, previewNotice, previewTitle, hidden, preview, abort };
}
