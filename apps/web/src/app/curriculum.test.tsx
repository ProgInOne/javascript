import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '../test/render-app.tsx';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const course = {
  id: 'js-basics',
  title: 'JavaScript 기초',
  summary: 'JS를 배워요',
  language: 'javascript',
  level: 'basic',
  estimatedMinutes: 90,
  lessonCount: 2,
};
const lessonSummary = (id: string, title: string) => ({
  id,
  title,
  summary: 's',
  kind: 'lesson',
  importance: 'core',
  estimatedMinutes: 45,
  exerciseCount: 12,
});
const lesson = {
  id: 'js-basics.start.first-program',
  title: '첫 프로그램',
  summary: 's',
  kind: 'lesson',
  importance: 'core',
  course: { id: 'js-basics', title: 'JavaScript 기초', language: 'javascript' },
  module: { id: 'js-basics.start', title: '시작하기' },
  objectives: ['출력할 수 있다'],
  estimatedMinutes: 45,
  readMinutes: 12,
  sections: [
    { id: 'objectives', kind: 'objectives', title: null },
    { id: 'intro', kind: 'intro', title: null },
  ],
  body: [
    {
      type: 'component',
      name: 'Section',
      props: { kind: 'objectives', id: 'objectives' },
      children: [{ type: 'paragraph', children: [{ type: 'text', value: '목표 본문' }] }],
    },
    { type: 'component', name: 'Section', props: { kind: 'intro', id: 'intro' }, children: [] },
  ],
  concepts: [
    {
      id: 'js.basics.statement',
      title: '문장',
      summary: 's',
      importance: 'core',
      role: 'introduces',
    },
  ],
  previous: null,
  next: { id: 'js-basics.start.reading-errors', title: '오류 읽기' },
  contentHash: 'h',
};

function api(_method: string, path: string) {
  if (path === '/settings') return { body: { theme: 'system' } };
  if (path === '/courses') {
    return {
      body: {
        packVersion: 'v',
        tracks: [{ id: 'web', title: '웹 기초', summary: '웹', courses: [course] }],
      },
    };
  }
  if (path === '/courses/js-basics') {
    return {
      body: {
        ...course,
        objectives: ['프로그램을 쓴다'],
        modules: [
          {
            id: 'js-basics.start',
            title: '시작하기',
            summary: 's',
            lessons: [
              lessonSummary(lesson.id, '첫 프로그램'),
              lessonSummary('js-basics.start.reading-errors', '오류 읽기'),
            ],
          },
        ],
      },
    };
  }
  if (path === `/lessons/${encodeURIComponent(lesson.id)}`) return { body: lesson };
  return {
    status: 404,
    body: { error: { code: 'NOT_FOUND', message: '단원을 찾을 수 없습니다.', retryable: false } },
  };
}

describe('lesson in this app', () => {
  it('names the walkthrough and its step in JS words and links MDN (lessonComponents.MdnLink)', async () => {
    const mdn = 'Web/JavaScript/Reference/Global_Objects/console/log';
    const jsLesson = {
      ...lesson,
      sections: [...lesson.sections, { id: 'walkthrough', kind: 'walkthrough', title: null }],
      body: [
        // The first step shows the objectives; the walkthrough waits for its own step.
        {
          type: 'component',
          name: 'Section',
          props: { kind: 'objectives', id: 'objectives' },
          children: [
            {
              type: 'paragraph',
              children: [
                { type: 'text', value: '자세히: ' },
                { type: 'component', name: 'MdnLink', props: { path: mdn }, children: [] },
              ],
            },
          ],
        },
        ...lesson.body.slice(1),
        { type: 'component', name: 'Section', props: { kind: 'walkthrough', id: 'walkthrough' } },
      ],
    };
    renderApp(`/learn/${lesson.id}`, (method: string, path: string) =>
      path === `/lessons/${encodeURIComponent(lesson.id)}` ? { body: jsLesson } : api(method, path),
    );
    const toc = await screen.findByRole('navigation', { name: '목차' });
    expect(within(toc).getByRole('link', { name: '실행 결과 해설' })).toBeVisible();
    expect(screen.getAllByText('직접 해 보기').length).toBeGreaterThan(0);
    const link = await screen.findByRole('link', { name: /^MDN: log/ });
    expect(link).toHaveAttribute('href', `https://developer.mozilla.org/ko/docs/${mdn}`);
    expect(link).toHaveAttribute('target', '_blank');
  });
});

describe('course list in this app', () => {
  it('names the course language (codeLanguage.courseLabels)', async () => {
    renderApp('/courses', api);
    // Exact text: the label, not the course title "JavaScript 기초".
    expect(
      await screen.findByText('JavaScript', { selector: '[data-course-card] *' }),
    ).toBeVisible();
  });
});
