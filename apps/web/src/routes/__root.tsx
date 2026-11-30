import { EmptyState, UiProvider } from '@proginone/ui';
import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, Link, Outlet, useRouterState } from '@tanstack/react-router';
import { Compass } from 'lucide-react';
import { AppError } from '@proginone/web-kit/shell/AppError';
import { AppHeader } from '../app/AppHeader.tsx';
import { JS_WEB_APP } from '../app/identity.ts';
import { WebKitProvider } from '@proginone/web-kit/shell/identity';
import { RouteAnnouncer } from '@proginone/web-kit/shell/RouteAnnouncer';
import { ThemeSync } from '@proginone/web-kit/shell/ThemeSync';
import { sendHeartbeat } from '@proginone/web-kit/api/queries';
import { lessonIdOfPath, useActivityHeartbeat } from '../features/activity/useActivityHeartbeat.ts';
import { AiEventsSync } from '../features/ai/api.ts';
import { ShortcutHelp } from '../features/shortcuts/ShortcutHelp.tsx';

export interface RouterContext {
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  errorComponent: (props) => (
    <Shell>
      <AppError {...props} />
    </Shell>
  ),
  notFoundComponent: () => (
    <EmptyState
      icon={Compass}
      headingLevel={1}
      title="찾는 화면이 없어요"
      description="주소가 바뀌었거나 아직 만들어지지 않은 화면이에요."
      action={<Link to="/">대시보드로 가기</Link>}
    />
  ),
});

function Shell({ children }: { children: React.ReactNode }) {
  // The learning screen has its own focused header (docs/design/ui-ux.md#학습-화면-공통-구조).
  // Onboarding is a standalone first-run flow without the global header.
  const focused = useRouterState({
    select: (s) =>
      s.location.pathname.startsWith('/learn/') || s.location.pathname === '/onboarding',
  });
  return (
    <WebKitProvider identity={JS_WEB_APP}>
      <UiProvider>
        <a
          className="absolute -top-24 left-4 z-[calc(var(--z-header)+1)] rounded-md bg-surface px-4 py-2 text-fg shadow-2 focus:top-2"
          href="#main"
        >
          본문으로 건너뛰기
        </a>
        {!focused && <AppHeader />}
        <main id="main">{children}</main>
        <RouteAnnouncer />
      </UiProvider>
    </WebKitProvider>
  );
}

function ActivityHeartbeat() {
  // Reading or practising a lesson: its time also counts as the lesson's actual time (FR-GOAL-02).
  const lessonId = useRouterState({ select: (s) => lessonIdOfPath(s.location.pathname) });
  useActivityHeartbeat(sendHeartbeat, lessonId);
  return null;
}

function RootLayout() {
  return (
    <Shell>
      <ThemeSync />
      <ActivityHeartbeat />
      <AiEventsSync />
      <ShortcutHelp />
      <Outlet />
    </Shell>
  );
}
