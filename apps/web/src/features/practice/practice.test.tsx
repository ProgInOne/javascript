import { SETTINGS_DEFAULTS, type PracticeSetView, type Settings } from '@proginone/shared';
import { type RunPlan } from '@proginone/run-contract';
import type * as RunnerModule from '../runner/runner.ts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '../../test/render-app.tsx';
import {
  attemptResponse,
  FIX,
  fixView,
  HINTS,
  item,
  lesson,
  LESSON_ID,
  MCQ,
  mcqView,
  practiceSet,
  runResult,
  SET_ID,
} from '../../test/practice-fixtures.ts';

// The sandbox needs a real browser (covered by Playwright); here the runner is a fake host.
const runs: RunPlan[] = [];
vi.mock('../runner/runner.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof RunnerModule>();
  const host = {
    run: (plan: RunPlan) => {
      runs.push(plan);
      return Promise.resolve(runResult(['7000']));
    },
    abort: () => undefined,
    ready: () => Promise.resolve(),
    dispose: () => undefined,
    stats: { shellsCreated: 1, usingFallback: false },
  };
  return { ...actual, consoleRunner: () => host, previewRunner: () => host };
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});
beforeEach(() => {
  runs.length = 0;
});

const plan = (purpose: string) => ({
  v: 1,
  mode: 'js-console',
  purpose,
  files: [{ path: 'main.js', language: 'js', content: 'x' }],
  entry: 'main.js',
  timers: 'real',
  checks: { v: 1, expose: [], steps: [] },
});

/** A fake practice API with a mutable set. */
function practiceApi(
  initial: PracticeSetView = practiceSet(),
  settings: Partial<Settings> = {},
  outcomeQueue: Record<string, ('correct' | 'incorrect')[]> = {},
) {
  let set = initial;
  let hints = 0;
  const outcomes: Record<string, ('correct' | 'incorrect')[]> = {
    [MCQ]: ['incorrect', 'correct'],
    [FIX]: ['correct'],
    ...outcomeQueue,
  };
  const handler = (method: string, path: string, body: unknown) => {
    if (path === '/settings') return { body: { ...SETTINGS_DEFAULTS, ...settings } };
    if (path === `/lessons/${encodeURIComponent(LESSON_ID)}`) return { body: lesson };
    if (method === 'POST' && path === '/practice-sets') return { body: set };
    if (path === `/practice-sets/${SET_ID}`) return { body: set };
    if (method === 'POST' && path === `/practice-sets/${SET_ID}/finish`) {
      const last = set.items.at(-1)?.id ?? '';
      const correct = set.items.filter((i) => i.lastOutcome === 'correct').length;
      const done = attemptResponse(set, last, 'correct', { completed: true }).set;
      const result = done.result && { ...done.result, correct };
      set = { ...set, status: 'completed', nextItemId: null, result };
      return { body: { set: { ...done, result }, masteryChanges: [] } };
    }
    if (path.startsWith(`/exercises/${encodeURIComponent(MCQ)}?`)) return { body: mcqView };
    if (path.startsWith(`/exercises/${encodeURIComponent(FIX)}?`)) return { body: fixView };
    if (path.endsWith('/run-plan')) {
      return { body: plan((body as { purpose: string }).purpose) };
    }
    if (path.endsWith('/hints')) {
      hints++;
      return {
        body: { level: hints, text: HINTS[hints - 1], hintCount: 3, remaining: 3 - hints },
      };
    }
    if (method === 'POST' && path === '/attempts') {
      const req = body as { practiceSetItemId: string; exerciseId: string };
      const outcome = outcomes[req.exerciseId]?.shift() ?? 'correct';
      const prev = set.items.find((i) => i.id === req.practiceSetItemId);
      const res = attemptResponse(set, req.practiceSetItemId, outcome, {
        attempts: (prev?.attempts ?? 0) + 1,
      });
      set = {
        ...set,
        status: res.set.status,
        items: set.items.map((i) =>
          i.id === req.practiceSetItemId
            ? { ...i, status: 'answered', attempts: res.item.attempts, lastOutcome: outcome }
            : i,
        ),
        result: res.set.result,
      };
      return { status: 201, body: res };
    }
    return {
      status: 404,
      body: { error: { code: 'NOT_FOUND', message: '없음', retryable: false } },
    };
  };
  return handler;
}

// The practice screens are web-kit's (third extraction 3b-3, D-101) and tested there. This file
// covers what this app plugs into them: the browser runtime (`useJsItemRuntime`) and the
// resizable code layout (`CodeItemLayout`).
describe('JS practice item in the shared practice screen', () => {
  it('runs code in the sandbox for grading and ends with the completion summary', async () => {
    const user = userEvent.setup();
    const first = practiceSet().items[0];
    const answered = practiceSet({
      items: practiceSet().items.map((i, n) =>
        n === 0 ? { ...i, status: 'answered', attempts: 1, lastOutcome: 'correct' } : i,
      ),
      progress: { total: 2, answered: 1, skipped: 0, pending: 1 },
    });
    const { calls, router } = renderApp(
      `/learn/${LESSON_ID}?mode=practice&set=${SET_ID}&i=2`,
      practiceApi(answered),
    );
    expect(first).toBeDefined();
    expect(await screen.findByRole('heading', { name: /문제 2/ })).toBeVisible();
    // The renderer loads lazily (app/language-parts.tsx).
    expect(await screen.findByText('계산식이 글자로 나와요.')).toBeVisible();

    // ⌘' runs without grading.
    await user.keyboard("{Control>}'{/Control}");
    await waitFor(() => {
      expect(runs.map((r) => r.purpose)).toEqual(['interactive']);
    });

    await user.click(screen.getByRole('button', { name: /확실해요/ }));
    expect(await screen.findByRole('heading', { name: '정답이에요.' })).toBeVisible();
    expect(runs.map((r) => r.purpose)).toEqual(['interactive', 'grading']);
    const attempt = calls.find((c) => c.path === '/attempts');
    expect(attempt?.body).toMatchObject({
      exerciseId: FIX,
      answer: { files: [{ path: 'main.js', content: 'console.log("3500 * 2");\n' }] },
      runResult: { status: 'completed' },
    });

    await user.click(screen.getByRole('button', { name: '결과 보기' }));
    expect(
      await screen.findByRole('heading', { name: /첫 프로그램 단원을 마쳤어요/ }),
    ).toBeVisible();
    expect(screen.getByText('연습 2문제 · 정답 2')).toBeVisible();
    expect(screen.getByText(/정답 비율 100%/)).toBeVisible();
    expect(router.state.location.search).toEqual({ mode: 'practice', set: SET_ID });
    expect(screen.getByRole('link', { name: /다음 단원: 오류 읽기/ })).toHaveAttribute(
      'href',
      '/learn/js-basics.start.reading-errors',
    );
  });

  it('resizes the problem panel on wide screens and remembers the share per type (D-067)', async () => {
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({
          matches: query === '(min-width: 1280px)',
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
    localStorage.setItem('proginone:panel:results-collapsed', 'true');
    const user = userEvent.setup();
    renderApp(`/learn/${LESSON_ID}?mode=practice&set=${SET_ID}&i=2`, practiceApi());
    expect(await screen.findByRole('heading', { name: /문제 2/ })).toBeVisible();
    const handle = screen.getByRole('separator', { name: '문제 패널 폭' });
    expect(handle).toHaveAttribute('aria-valuenow', '40');
    expect(handle).toHaveAttribute('aria-valuetext', '40%');
    handle.focus();
    await user.keyboard('{End}');
    expect(handle).toHaveAttribute('aria-valuenow', '55');
    expect(localStorage.getItem('proginone:panel:practice-split:fix_bug')).toBe('55');
    expect(handle.closest('.practice-layout')).toHaveStyle({ '--problem-share': '55%' });
    // The folded results stay folded from the last visit.
    expect(screen.getByRole('button', { name: '결과 펼치기' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await user.dblClick(handle);
    expect(handle).toHaveAttribute('aria-valuenow', '40');
    expect(localStorage.getItem('proginone:panel:practice-split:fix_bug')).toBeNull();
  });

  it('runs a graded predict-output snippet with "실제로 실행" and clears it on "다시 풀기"', async () => {
    const PREDICT = `${LESSON_ID}.predict-sum`;
    const predictView = {
      ...mcqView,
      id: PREDICT,
      type: 'predict_output',
      prompt: '출력을 예측하세요.',
      publicSpec: { lang: 'js', code: 'console.log(3500 * 2);', answerKind: 'console' },
    };
    const api = practiceApi(
      practiceSet({ items: [item(0, PREDICT, 'predict_output')] }),
      {},
      {
        [PREDICT]: ['incorrect'],
      },
    );
    const user = userEvent.setup();
    renderApp(`/learn/${LESSON_ID}?mode=practice&set=${SET_ID}&i=1`, (method, path, body) =>
      path.startsWith(`/exercises/${encodeURIComponent(PREDICT)}?`)
        ? { body: predictView }
        : api(method, path, body),
    );
    await user.type(await screen.findByRole('textbox'), '7000');
    // Nothing runs before grading: the prediction comes first.
    expect(screen.queryByRole('button', { name: '실제로 실행' })).toBeNull();
    await user.click(screen.getByRole('button', { name: /확실해요/ }));
    await user.click(await screen.findByRole('button', { name: '실제로 실행' }));
    await waitFor(() => {
      expect(runs).toHaveLength(1);
    });
    expect(runs[0]).toMatchObject({
      mode: 'js-console',
      purpose: 'interactive',
      files: [{ path: 'main.js', content: 'console.log(3500 * 2);' }],
    });
    // The prediction and the actual output side by side.
    expect(await screen.findByRole('columnheader', { name: '실제' })).toBeVisible();

    await user.click(screen.getByRole('button', { name: '다시 풀기' }));
    expect(screen.queryByRole('button', { name: '실제로 실행' })).toBeNull();
    expect(screen.queryByRole('columnheader', { name: '실제' })).toBeNull();
  });
});
