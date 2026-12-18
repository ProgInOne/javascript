import type { MockExamAvailability, MockExamStatus } from '@proginone/shared';

export const STATUS_LABELS: Readonly<Record<MockExamStatus, string>> = {
  generating: '만드는 중',
  ready: '시작 전',
  in_progress: '진행 중',
  completed: '완료',
  failed: '실패',
  abandoned: '포기',
};

/** Clock text of a remaining time (`mm:ss`, hours when longer). */
export function clockText(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hours > 0
    ? `${String(hours)}:${pad(minutes)}:${pad(seconds)}`
    : `${pad(minutes)}:${pad(seconds)}`;
}

export const minutesText = (seconds: number) => `${String(Math.round(seconds / 60))}분`;

export function dateTimeText(ms: number): string {
  return new Date(ms).toLocaleString('ko-KR', {
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function resetText(resetsAt: string | null): string {
  if (!resetsAt) return '';
  const date = new Date(resetsAt);
  if (Number.isNaN(date.getTime())) return '';
  return ` (${date.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })} 초기화)`;
}

/** Why creating a mock exam is unavailable now, or null when it is available. */
export function unavailableText(avail: MockExamAvailability): string | null {
  switch (avail.reason) {
    case null:
      return null;
    case 'ai_not_connected':
      return 'AI가 연결되지 않았어요. 설정 > AI에서 Codex를 연결하면 모의고사를 만들 수 있어요.';
    case 'rate_limited':
      return `AI 사용이 일시 제한되어 있어요.${resetText(avail.resetsAt)} 초기화되면 다시 시도해 주세요.`;
    case 'usage_too_high': {
      const now = avail.highestUsedPercent === null ? '' : ` ${String(avail.highestUsedPercent)}%`;
      return `AI 사용량${now}가 기준 ${String(avail.maxStartUsedPercent)}%를 넘어 지금은 만들 수 없어요.${resetText(avail.resetsAt)}`;
    }
    case 'exam_in_progress':
      return '진행 중이거나 만드는 중인 모의고사가 있어요.';
  }
}

const GENERATION_ERRORS: Readonly<Record<string, string>> = {
  AI_NOT_CONNECTED: 'AI가 연결되지 않아 모의고사를 만들지 못했어요.',
  AI_RATE_LIMITED:
    'AI 사용량 한도에 도달해 모의고사를 완성하지 못했어요. 사용량이 초기화된 뒤 다시 시도해 주세요.',
  VERIFICATION_TIMEOUT:
    '실행 검증 응답이 시간 안에 오지 않아 모의고사 생성을 멈췄어요. 다시 시도해 주세요.',
  AI_BAD_OUTPUT:
    'AI가 만든 문제가 형식에 맞지 않아 모의고사를 만들지 못했어요. 다시 시도해 주세요.',
  AI_TIMEOUT: 'AI 응답이 시간 안에 오지 않아 모의고사 생성을 멈췄어요. 다시 시도해 주세요.',
  AI_PROVIDER_ERROR: 'AI 제공자에 문제가 생겨 모의고사를 만들지 못했어요. 다시 시도해 주세요.',
  AI_CANCELLED: '모의고사 만들기가 취소되었어요.',
};

export const generationErrorText = (code: string | null): string =>
  code
    ? (GENERATION_ERRORS[code] ?? `모의고사를 만들지 못했어요. (${code})`)
    : '모의고사를 만들지 못했어요.';

const JOB_STATUS_TEXT: Readonly<Record<string, string>> = {
  queued: '시작을 기다리는 중',
  generating: '문제를 만드는 중',
  verifying: '만든 문제를 실행으로 확인하는 중',
  completed: '마무리하는 중',
  failed: '만들지 못했어요',
  cancelled: '취소됨',
};

export const jobStatusText = (status: string): string => JOB_STATUS_TEXT[status] ?? status;

/** `YYYY-MM-DD HH:MM` without locale differences, for the result/time summaries. */
export function elapsedText(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return minutes > 0 ? `${String(minutes)}분 ${String(seconds)}초` : `${String(seconds)}초`;
}
