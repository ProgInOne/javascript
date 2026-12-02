import type { AIStatusResponse } from '@proginone/shared';
import { WEB_KIT_ROUTES } from '@proginone/web-kit/routes';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '../test/render-app.tsx';
import { controlledSse } from '../test/sse.ts';
import { codeLanguageKey, fenceKey } from './language.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

const notFound = {
  status: 404,
  body: { error: { code: 'NOT_FOUND', message: '없음', retryable: false } },
};

const loggedOut: AIStatusResponse = {
  provider: 'codex',
  status: { state: 'logged_out' },
  usage: null,
  pendingLogin: null,
};

/** Fake API for the settings screens; `route` answers anything else first. */
function renderSettings(
  path: string,
  route: (method: string, path: string) => { status?: number; body: unknown } | undefined = () =>
    undefined,
) {
  const events = controlledSse();
  return renderApp(path, (method, apiPath) => {
    const custom = route(method, apiPath);
    if (custom) return custom;
    if (apiPath === '/settings') return { body: { theme: 'system' } };
    if (apiPath === '/ai/events') return events.response;
    if (apiPath === '/ai/status') return { body: loggedOut };
    if (apiPath === '/ai/models') return { body: { models: [] } };
    if (apiPath === '/backups/location') {
      return {
        body: {
          path: '/data/backups',
          defaultPath: '/data/backups',
          source: 'default',
          editable: true,
          cloudSynced: false,
        },
      };
    }
    if (apiPath === '/backups') return { body: { backups: [] } };
    if (apiPath === '/learner') {
      return { body: { experienceLevel: 'none', onboardedAt: null, needsOnboarding: true } };
    }
    return notFound;
  });
}

describe('JS language for web-kit', () => {
  it('highlights snippets by course language, HTML only when it has markup', () => {
    expect(codeLanguageKey('javascript', 'let a = 1;')).toBe('js');
    expect(codeLanguageKey('css', 'a { color: red; }')).toBe('css');
    expect(codeLanguageKey('html', '<p>안녕</p>')).toBe('html');
    expect(codeLanguageKey('html', 'site/\n  index.html')).toBeNull();
    expect(codeLanguageKey('python', 'print(1)')).toBeNull();
    expect(codeLanguageKey(null, 'x')).toBeNull();
  });

  it('labels the js, javascript, html and css fences, nothing else', () => {
    expect(['js', 'javascript', 'html', 'css', 'go', 'output'].map(fenceKey)).toEqual([
      'js',
      'js',
      'html',
      'css',
      null,
      null,
    ]);
  });
});

describe('web-kit screens in this app', () => {
  it('has a route for every path the shared screens link to', () => {
    const { router } = renderSettings('/settings/appearance');
    const paths = new Set(
      Object.keys(router.routesByPath).map((p) => (p.length > 1 ? p.replace(/\/$/, '') : p)),
    );
    for (const path of WEB_KIT_ROUTES) expect(paths, path).toContain(path);
  });

  it('tells that my code and the last run go to the AI (the browser runs it)', async () => {
    renderSettings('/settings/ai');
    const scope = await screen.findByRole('region', { name: 'AI에 보내는 정보' });
    const [sent] = within(scope).getAllByRole('list');
    if (!sent) throw new Error('list missing');
    expect(within(sent).getByText(/내 코드와 마지막 실행 결과/)).toBeVisible();
  });

  it('describes the workbench theme with the console, and the header uses the app name', async () => {
    renderSettings('/settings/appearance');
    expect(await screen.findByText('밝은 바탕의 코드 에디터와 콘솔 (기본)')).toBeVisible();
    expect(screen.getByText('실습의 코드 에디터와 콘솔만 어둡게')).toBeVisible();
    expect(screen.getByRole('link', { name: 'ProgInOne 대시보드' })).toBeVisible();
  });

  it('lists the JS shortcuts in their groups', async () => {
    const user = userEvent.setup();
    renderSettings('/settings/appearance');
    await screen.findByText('밝은 바탕의 코드 에디터와 콘솔 (기본)');
    await user.keyboard('?');
    const dialog = await screen.findByRole('dialog', { name: '단축키' });
    const group = (title: string) => {
      const section = within(dialog).getByRole('heading', { name: title }).parentElement;
      if (!section) throw new Error(`group ${title} missing`);
      return within(section);
    };
    expect(group('학습 화면').getByText(/레슨 예제 실행/)).toBeVisible();
    expect(group('문제').getByText('코드 실행 (채점 없이)')).toBeVisible();
    expect(group('문제').getByText(/파슨스/)).toBeVisible();
  });

  it('goes to onboarding after a data reset (the dashboard sends a new learner there)', async () => {
    const { router } = renderSettings('/settings/data', (method, path) =>
      method === 'POST' && path === '/data/reset'
        ? {
            body: {
              backup: {
                id: 'pre-reset:r',
                kind: 'pre-reset',
                createdAt: '2026-11-15T01:00:00.000Z',
                appVersion: '1.0.0',
                schemaMigration: '0005_session_summaries',
                sizeBytes: 1000,
              },
            },
          }
        : undefined,
    );
    const region = await screen.findByRole('region', { name: '학습 데이터 초기화' });
    await userEvent.type(
      within(region).getByRole('textbox', { name: /"초기화"를 입력하세요/ }),
      '초기화',
    );
    await userEvent.click(within(region).getByRole('button', { name: '학습 데이터 초기화' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/onboarding');
    });
  });
});
