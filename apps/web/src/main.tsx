import '@proginone/ui/fonts.css';
import '@proginone/ui/tokens.css';
import './app/tailwind.css';
import '@proginone/web-kit/styles/shell.css';
import '@proginone/web-kit/styles/lesson.css';
import '@proginone/web-kit/styles/practice.css';
import './app/practice-js.css';
import '@proginone/web-kit/styles/ai.css';
import '@proginone/web-kit/styles/tutor.css';
import '@proginone/web-kit/styles/learning.css';
import '@proginone/web-kit/styles/dashboard.css';
import '@proginone/web-kit/styles/review.css';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ApiRequestError } from '@proginone/web-kit/api/client';
import { installGlobalErrorReporting } from '@proginone/web-kit/lib/client-errors';
import { installStaleBuildReload } from '@proginone/web-kit/lib/stale-build';
import { routeTree } from './routeTree.gen.ts';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Retry only what the server marks as retryable (network, maintenance).
      retry: (count, error) => error instanceof ApiRequestError && error.retryable && count < 2,
      refetchOnWindowFocus: false,
    },
  },
});

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
  scrollRestoration: true,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

installGlobalErrorReporting();
installStaleBuildReload();

const root = document.getElementById('root');
if (!root) throw new Error('#root is missing');
createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
