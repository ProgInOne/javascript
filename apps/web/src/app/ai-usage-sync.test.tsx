import { aiStatusResponseSchema, type AIStatusResponse } from '@proginone/shared';
import { aiStatusKey } from '@proginone/web-kit/ai/api';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiUsageSync } from './ai-usage-sync.tsx';

const status = (usedPercent: number): AIStatusResponse => ({
  provider: 'codex',
  status: { state: 'ready', planType: 'pro' },
  usage: {
    windows: [
      {
        id: 'primary',
        usedPercent,
        windowDurationMins: 10_080,
        resetsAt: '2026-12-28T00:00:00.000Z',
      },
    ],
    highestUsedPercent: usedPercent,
    updatedAt: 1,
  },
  pendingLogin: null,
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('AiUsageSync', () => {
  it('refreshes the cached usage every 30 seconds while the provider is connected', async () => {
    vi.useFakeTimers();
    const client = new QueryClient();
    client.setQueryData(aiStatusKey, status(62));
    const fresh = status(70);
    const fetchMock = vi.fn((_input: string, _init?: RequestInit) =>
      Promise.resolve(
        new Response(JSON.stringify(fresh), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <QueryClientProvider client={client}>
        <AiUsageSync />
      </QueryClientProvider>,
    );
    expect(fetchMock).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/v1/ai/status');
    expect(
      aiStatusResponseSchema.parse(client.getQueryData(aiStatusKey)).usage?.highestUsedPercent,
    ).toBe(70);
  });

  it('does not start Codex when the provider is not connected', async () => {
    vi.useFakeTimers();
    const client = new QueryClient();
    client.setQueryData(aiStatusKey, {
      provider: 'codex',
      status: { state: 'idle' },
      usage: null,
      pendingLogin: null,
    } satisfies AIStatusResponse);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(
      <QueryClientProvider client={client}>
        <AiUsageSync />
      </QueryClientProvider>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(90_000);
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
