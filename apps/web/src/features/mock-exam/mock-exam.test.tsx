import type { MockExam, MockExamItemView } from '@proginone/shared';
import type * as RunnerModule from '../runner/runner.ts';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '../../test/render-app.tsx';

const run = (lines: string[]) => ({
  v: 1 as const,
  type: 'result' as const,
  runId: 'r1',
  status: 'completed' as const,
  durationMs: 3,
  console: lines.map((line, i) => ({
    seq: i,
    level: 'log' as const,
    args: [{ t: 'string' as const, v: line }],
    at: i,
  })),
  consoleTruncated: false,
  droppedConsoleEntries: 0,
  errors: [],
  observations: [],
  pendingAtEnd: { timers: 0, intervals: 0 },
});

vi.mock('../runner/runner.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof RunnerModule>();
  const host = {
    run: () => Promise.resolve(run(['2'])),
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

const T0 = Date.UTC(2026, 11, 18, 0, 0, 0);
const EXAM_ID = '01JD3Z8Q6V2K9M4T7R1X5W0MK1';
const ITEM1 = '01JD3Z8Q6V2K9M4T7R1X5W0IT1';
const ITEM2 = '01JD3Z8Q6V2K9M4T7R1X5W0IT2';

const courseList = {
  packVersion: '2026.11.14.1',
  tracks: [
    {
      id: 'web',
      title: '웹',
      summary: '웹 기초',
      courses: [
        {
          id: 'js-basics',
          title: 'JavaScript 기초',
          summary: '기초',
          language: 'javascript',
          level: 'basic',
          estimatedMinutes: 600,
          lessonCount: 10,
        },
      ],
    },
  ],
};

const exerciseView = (id: string) => ({
  id,
  type: 'mcq_single',
  category: 'recognition' as const,
  difficulty: 1,
  lessonId: null,
  prompt: '`console.log`는 무엇을 하나요?',
  code: null,
  codeLanguage: null,
  publicSpec: {
    codeOptions: false,
    options: [
      { id: 'a', text: '콘솔에 글자를 보여 준다' },
      { id: 'b', text: '값을 저장한다' },
      { id: 'c', text: '함수를 끝낸다' },
    ],
  },
  estimatedSeconds: 40,
  requiresRun: false,
  writing: false,
  hintCount: 3,
  openedHints: [],
  solutionViewed: false,
});

const item = (id: string, position: number, exId: string): MockExamItemView => ({
  id,
  position,
  status: 'pending',
  reviewSkipped: false,
  exercise: exerciseView(exId),
});

const exam = (over: Partial<MockExam> = {}): MockExam => ({
  id: EXAM_ID,
  courseId: 'js-basics',
  title: 'JavaScript 기초',
  status: 'ready',
  count: 10,
  timeLimitSeconds: 900,
  createdAt: T0,
  startedAt: null,
  deadlineAt: null,
  completedAt: null,
  errorCode: null,
  job: null,
  items: [item(ITEM1, 0, 'gen.a'), item(ITEM2, 1, 'gen.b')],
  result: null,
  ...over,
});

const inProgress = () =>
  exam({
    status: 'in_progress',
    startedAt: T0,
    deadlineAt: Date.now() + 15 * 60_000,
    items: [item(ITEM1, 0, 'gen.a'), item(ITEM2, 1, 'gen.b')],
  });

const completed = () =>
  exam({
    status: 'completed',
    startedAt: T0,
    deadlineAt: T0 + 900_000,
    completedAt: T0 + 300_000,
    result: {
      score: 50,
      correctCount: 1,
      total: 2,
      elapsedMs: 300_000,
      timedOut: false,
      items: [
        {
          itemId: ITEM1,
          position: 0,
          status: 'answered',
          correct: true,
          answer: { kind: 'choice', choiceId: 'a', text: '콘솔에 글자를 보여 준다' },
          feedback: [],
          explanation: '출력합니다.',
          solution: { kind: 'choice', choiceId: 'a', text: '콘솔에 글자를 보여 준다' },
          reviewSkipped: false,
          exercise: exerciseView('gen.a'),
        },
        {
          itemId: ITEM2,
          position: 1,
          status: 'unanswered',
          correct: false,
          answer: { kind: 'none' },
          feedback: [],
          explanation: '해설',
          solution: { kind: 'choice', choiceId: 'a', text: '콘솔에 글자를 보여 준다' },
          reviewSkipped: true,
          exercise: exerciseView('gen.b'),
        },
      ],
      concepts: [{ conceptId: 'js.concept', title: 'console.log', correct: 1, total: 2 }],
    },
  });

describe('mock exam screens', () => {
  it('warns with the reason when the usage gate blocks creating a mock exam', async () => {
    const user = userEvent.setup();
    renderApp('/mock-exams', (method, path) => {
      if (path === '/mock-exams/availability')
        return {
          body: {
            available: false,
            reason: 'usage_too_high',
            maxStartUsedPercent: 50,
            highestUsedPercent: 62,
            resetsAt: '2026-12-18T15:00:00.000Z',
            activeMockExamId: null,
          },
        };
      if (path === '/mock-exams') return { body: { exams: [] } };
      if (path === '/courses') return { body: courseList };
      return { status: 404, body: {} };
    });
    expect(await screen.findByRole('heading', { name: '모의고사' })).toBeInTheDocument();
    expect(await screen.findByText(/AI 사용량 62%/)).toBeInTheDocument();
    const button = screen.getByRole('button', { name: '모의고사 만들기' });
    expect(button).toBeEnabled();
    await user.click(button);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/AI 사용량 62%/)).toBeInTheDocument();
    expect(
      within(dialog).getByRole('heading', { name: '지금은 모의고사를 만들 수 없어요' }),
    ).toBeInTheDocument();
  });

  it('offers a shortcut to the AI settings when the AI is not connected', async () => {
    const user = userEvent.setup();
    renderApp('/mock-exams', (method, path) => {
      if (path === '/mock-exams/availability')
        return {
          body: {
            available: false,
            reason: 'ai_not_connected',
            maxStartUsedPercent: 50,
            highestUsedPercent: null,
            resetsAt: null,
            activeMockExamId: null,
          },
        };
      if (path === '/mock-exams') return { body: { exams: [] } };
      if (path === '/courses') return { body: courseList };
      return { status: 404, body: {} };
    });
    await user.click(await screen.findByRole('button', { name: '모의고사 만들기' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('link', { name: 'AI 설정으로 가기' })).toHaveAttribute(
      'href',
      '/settings/ai',
    );
  });

  it('creates a mock exam and opens it', async () => {
    const user = userEvent.setup();
    const { calls } = renderApp('/mock-exams', (method, path, body) => {
      if (path === '/mock-exams/availability')
        return {
          body: {
            available: true,
            reason: null,
            maxStartUsedPercent: 50,
            highestUsedPercent: 12,
            resetsAt: null,
            activeMockExamId: null,
          },
        };
      if (path === '/mock-exams' && method === 'GET') return { body: { exams: [] } };
      if (path === '/mock-exams' && method === 'POST') {
        expect(body).toEqual({ courseId: 'js-basics', count: 10, timeLimitSeconds: 900 });
        return { status: 201, body: exam({ status: 'generating' }) };
      }
      if (path === `/mock-exams/${EXAM_ID}`) return { body: exam() };
      if (path === '/courses') return { body: courseList };
      return { status: 404, body: {} };
    });
    await user.click(await screen.findByRole('button', { name: '모의고사 만들기' }));
    expect(await screen.findByRole('heading', { name: '모의고사 준비' })).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST' && c.path === '/mock-exams')).toBe(true);
  });

  it('starts the exam, submits an item, finalizes and shows the result', async () => {
    const user = userEvent.setup();
    const { calls } = renderApp(`/mock-exams/${EXAM_ID}`, (method, path) => {
      if (method === 'GET' && path === `/mock-exams/${EXAM_ID}`) return { body: exam() };
      if (method === 'POST' && path === `/mock-exams/${EXAM_ID}/start`)
        return { body: inProgress() };
      if (method === 'POST' && path === `/mock-exams/${EXAM_ID}/items/${ITEM1}/attempts`)
        return { status: 201, body: { itemId: ITEM1, attemptId: 'AT1', status: 'answered' } };
      if (method === 'POST' && path === `/mock-exams/${EXAM_ID}/submit`)
        return { body: completed() };
      return { status: 404, body: {} };
    });

    await user.click(await screen.findByRole('button', { name: '시험 시작' }));
    expect(await screen.findByRole('heading', { name: '문제 1 / 2' })).toBeInTheDocument();
    expect(screen.getByRole('timer', { name: '남은 시간' })).toHaveTextContent(/\d{2}:\d{2}/);

    await user.click(await screen.findByRole('radio', { name: /콘솔에 글자를 보여 준다/ }));
    await user.click(screen.getByRole('button', { name: '제출' }));
    expect(
      await screen.findByText(/제출했어요\. 정오와 해설은 최종 제출 후에 볼 수 있어요/),
    ).toBeInTheDocument();
    const attempt = calls.find((c) => c.path.endsWith(`/items/${ITEM1}/attempts`));
    expect(attempt?.body).toMatchObject({ answer: { optionId: 'a' } });

    await user.click(screen.getByRole('button', { name: '최종 제출' }));
    expect(await screen.findByText(/답하지 않은 1문항은 오답 처리돼요/)).toBeInTheDocument();
    const submitButtons = screen.getAllByRole('button', { name: '최종 제출' });
    const confirmButton = submitButtons.at(-1);
    if (!confirmButton) throw new Error('no final submit button');
    await user.click(confirmButton);

    expect(await screen.findByRole('heading', { name: '모의고사를 마쳤어요' })).toBeInTheDocument();
    expect(screen.getByText(/2문항 중 1문항 정답/)).toBeInTheDocument();
    expect(screen.getByText('50점', { exact: false })).toBeInTheDocument();
  });

  it('runs the verification handshake for generated candidates while polling', async () => {
    let generated = false;
    const { calls } = renderApp(`/mock-exams/${EXAM_ID}`, (method, path) => {
      if (method === 'GET' && path === `/mock-exams/${EXAM_ID}`) {
        if (generated) return { body: exam() };
        return {
          body: exam({
            status: 'generating',
            items: [],
            job: {
              id: 'JOB1',
              status: 'verifying',
              producedCount: 1,
              acceptedCount: 0,
              errorCode: null,
              verificationTasks: [
                {
                  candidateId: 'gen.p1',
                  type: 'predict_output',
                  difficulty: 2,
                  spec: { code: 'console.log(2);', answerKind: 'console' },
                  conceptIds: ['js.concept'],
                },
              ],
            },
          }),
        };
      }
      if (method === 'POST' && path === '/generated-exercises/gen.p1/run-plan') {
        return {
          body: {
            v: 1,
            mode: 'js-console',
            purpose: 'verification',
            files: [{ path: 'main.js', language: 'js', content: 'console.log(2);' }],
            entry: 'main.js',
            timers: 'real',
            checks: { v: 1, expose: [], steps: [] },
          },
        };
      }
      if (method === 'POST' && path === '/generated-exercises/gen.p1/verify') {
        return {
          body: {
            status: 'pass',
            expected: { kind: 'console', lines: ['2'] },
            messages: ['기대값 콘솔 1줄: 2'],
          },
        };
      }
      if (method === 'POST' && path === `/mock-exams/${EXAM_ID}/verifications`) {
        generated = true;
        return { body: exam() };
      }
      return { status: 404, body: {} };
    });

    expect(await screen.findByRole('heading', { name: '모의고사 준비' })).toBeInTheDocument();
    const sent = calls.find((c) => c.path.endsWith('/verifications'));
    expect(sent?.body).toMatchObject({
      results: [
        {
          candidateId: 'gen.p1',
          status: 'pass',
          expected: { kind: 'console', lines: ['2'] },
        },
      ],
    });
  });
});
