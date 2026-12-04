import type { WebKitExtensions, WebLanguageKit } from '@proginone/web-kit/language';
import { TYPE_LABELS } from '../features/practice/types.ts';

/**
 * Highlighting key of an exercise snippet in a course language. HTML course snippets without
 * markup (folder trees) are plain "코드"; any other course language (the API leaves it open,
 * D-092) or none is not highlighted.
 */
export function codeLanguageKey(courseLang: string | null, code: string): string | null {
  switch (courseLang) {
    case 'javascript':
      return 'js';
    case 'css':
      return 'css';
    case 'html':
      return /<[a-z!/]/i.test(code) ? 'html' : null;
    default:
      return null;
  }
}

const FENCE_KEYS: Readonly<Record<string, string>> = {
  js: 'js',
  javascript: 'js',
  html: 'html',
  css: 'css',
};

/** Highlighting key of a Markdown code fence (`javascript` → `js`), `null` for other languages. */
export function fenceKey(lang: string): string | null {
  return FENCE_KEYS[lang] ?? null;
}

/**
 * This app's language for the shared screens (web-kit `WebLanguageProvider`, D-101). The server's
 * pair is `JS_LANGUAGE` (apps/server/src/config/language.ts); both say the browser runs the code.
 */
export const JS_WEB_LANGUAGE: WebLanguageKit = {
  exercises: { typeLabels: TYPE_LABELS },
  // The learner's code runs in the browser (packages/runner), so the tutor may see the last run
  // and 설정 > AI says so (D-091).
  run: { kind: 'client' },
  codeLanguage: {
    keyOf: codeLanguageKey,
    fenceKey,
    courseLabels: { html: 'HTML', css: 'CSS', javascript: 'JavaScript' },
  },
  texts: {
    // The workbench theme also covers the console (D-024).
    workbenchLight: '밝은 바탕의 코드 에디터와 콘솔 (기본)',
    workbenchDark: '실습의 코드 에디터와 콘솔만 어둡게',
    // Concept pages link to MDN.
    referenceDocs: 'MDN 문서',
  },
};

/** This app's additions to the shared screens: the shortcuts of JS-only features. */
export const JS_WEB_EXTENSIONS: WebKitExtensions = {
  shortcutItems: [
    {
      group: '학습 화면',
      items: [{ keys: [['mod', 'Enter']], action: '레슨 예제 실행 (예제 안에 포커스가 있을 때)' }],
    },
    {
      group: '문제',
      items: [
        { keys: [['mod', "'"]], action: '코드 실행 (채점 없이)' },
        {
          keys: [['Enter'], ['Delete'], ['Alt', '↑'], ['Alt', '↓']],
          action: '파슨스: 조각 추가 / 되돌리기 / 줄 옮기기',
        },
      ],
    },
  ],
};
