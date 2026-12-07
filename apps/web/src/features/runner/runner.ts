import {
  createRunnerHost,
  preloadRunner,
  type RunnerHost,
  type RunnerNotice,
} from '@proginone/runner';

/**
 * The local server that serves `/sandbox/runner.html`. In production that is this page's origin;
 * under `pnpm dev` the page comes from Vite, so the server origin is injected at build time.
 */
const SERVER_ORIGIN =
  (import.meta.env['VITE_PROGINONE_SERVER_ORIGIN'] as string | undefined) ?? location.origin;

let hidden: RunnerHost | null = null;

/** Shared hidden runner for console runs (one shell, reused; the host replaces stuck shells). */
export function consoleRunner(): RunnerHost {
  hidden ??= createRunnerHost({ serverOrigin: SERVER_ORIGIN, placement: 'hidden' });
  return hidden;
}

/**
 * Gets the first run of a screen ready while the browser is idle (D-074): loads the prepare step
 * and connects the shared hidden shell, which otherwise both happen on the first "실행". Call it
 * from screens that can run code; returns a cleanup that cancels a warm-up not started yet.
 * Browsers without `requestIdleCallback` (and jsdom) skip it: it only saves time.
 */
export function warmRunner(): () => void {
  if (typeof requestIdleCallback !== 'function') return () => undefined;
  const id = requestIdleCallback(
    () => {
      void preloadRunner();
      consoleRunner()
        .ready()
        .catch(() => undefined); // the first run reports a shell that cannot start
    },
    { timeout: 2_000 },
  );
  return () => {
    cancelIdleCallback(id);
  };
}

const NOTICE_MESSAGES: Record<RunnerNotice, string> = {
  'navigation-blocked': '미리보기에서는 링크 이동과 폼 제출이 실제로 일어나지 않아요.',
};

/** Learner-facing copy for preview notices (docs/design/code-execution-sandbox.md#미리보기). */
export function noticeMessage(notice: RunnerNotice): string {
  return NOTICE_MESSAGES[notice];
}

export interface PreviewCallbacks {
  /** Learner-facing notices (e.g. a link the preview did not follow). */
  onNotice?: (message: string) => void;
  /**
   * The preview document's title for the tab bar (D-082), `''` when it has none. Learner code
   * controls it: render it as text only.
   */
  onTitle?: (title: string) => void;
}

/** A visible runner rendering into `container` (HTML preview). Dispose it when unmounting. */
export function previewRunner(
  container: HTMLElement,
  { onNotice, onTitle }: PreviewCallbacks = {},
): RunnerHost {
  return createRunnerHost({
    serverOrigin: SERVER_ORIGIN,
    placement: 'visible',
    container,
    ...(onNotice
      ? {
          onNotice: (notice: RunnerNotice) => {
            onNotice(noticeMessage(notice));
          },
        }
      : {}),
    ...(onTitle ? { onTitle } : {}),
  });
}

// Plans and status copy live in plans.ts, which loads without the runner (D-101, 3b-3).
export { examplePlan, statusMessage } from './plans.ts';
