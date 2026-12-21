import { aiStatusResponseSchema, type AIStatusResponse } from '@proginone/shared';
import { api } from '@proginone/web-kit/api/client';
import { aiStatusKey } from '@proginone/web-kit/ai/api';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

const REFRESH_MS = 30_000;

/**
 * Keeps the cached AI status usage fresh (D-104 start gate, 설정 > AI 사용량). Usage can move
 * while the app runs (turn events, or Codex outside the app), and the event stream only carries
 * what the provider announces. Every 30 seconds and when the window regains focus, read
 * `GET /ai/status` again — but only when the provider is already connected (`ready` or
 * `rate_limited`), so opening the app never starts Codex lazily on its own.
 */
export function AiUsageSync() {
  const client = useQueryClient();
  useEffect(() => {
    let inFlight = false;
    const refresh = async () => {
      if (inFlight || document.visibilityState === 'hidden') return;
      const current = client.getQueryData<AIStatusResponse>(aiStatusKey);
      const state = current?.status.state;
      if (state !== 'ready' && state !== 'rate_limited') return;
      inFlight = true;
      try {
        const next = await api('/ai/status', { schema: aiStatusResponseSchema });
        client.setQueryData(aiStatusKey, next);
      } catch {
        // Keep the last known status; the screen reports connection problems on its own.
      } finally {
        inFlight = false;
      }
    };
    const timer = setInterval(() => {
      void refresh();
    }, REFRESH_MS);
    const onFocus = () => {
      void refresh();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [client]);
  return null;
}
