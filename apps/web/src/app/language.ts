import type { WebKitExtensions, WebLanguageKit } from '@proginone/web-kit/language';
import {
  initialAnswer,
  isAnswerReady,
  notReadyReason,
  parsePublicSpec,
  type AnswerByType,
  type RenderableExercise,
  type RenderableTypeId,
} from '@proginone/exercise-kit-ui';
import type { CodeDraftFile } from '@proginone/shared';
import { loadLegacyDraft } from '../features/drafts/legacy.ts';
import { CODE_TYPES, TYPE_LABELS } from '../features/practice/types.ts';
import { useJsItemRuntime } from '../features/practice/useItemRuntime.ts';
import {
  JsCodeItemLayout,
  JsExerciseRenderer,
  JsLessonExample,
  JsLessonTryIt,
  MdnLink,
  projectPracticeMode,
} from './language-parts.tsx';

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

/** Editor files of a code answer (`{ files }`), or null for other answer shapes. */
export function codeFilesOfAnswer(answer: unknown): CodeDraftFile[] | null {
  if (!answer || typeof answer !== 'object' || !('files' in answer)) return null;
  const files = answer.files;
  if (!Array.isArray(files)) return null;
  return files.flatMap((f: unknown) => {
    if (!f || typeof f !== 'object') return [];
    const { path, content } = f as { path?: unknown; content?: unknown };
    return typeof path === 'string' && typeof content === 'string' ? [{ path, content }] : [];
  });
}

/**
 * This app's language for the shared screens (web-kit `WebLanguageProvider`, D-101). The server's
 * pair is `JS_LANGUAGE` (apps/server/src/config/language.ts); both say the browser runs the code.
 */
export const JS_WEB_LANGUAGE: WebLanguageKit = {
  exercises: {
    typeLabels: TYPE_LABELS,
    // Light functions of the exercise model; the renderers load lazily (language-parts.tsx).
    parsePublicSpec,
    initialAnswer: (exercise) => initialAnswer(exercise as RenderableExercise),
    isAnswerReady: (exercise, answer) =>
      isAnswerReady(exercise as RenderableExercise, answer as AnswerByType[RenderableTypeId]),
    notReadyReason: (exercise) => notReadyReason(exercise as RenderableExercise),
    Renderer: JsExerciseRenderer,
    codeTypes: CODE_TYPES,
    // Short types answered in the lesson body; code tasks there are "직접 써 보기" (TryIt).
    inlineTypes: new Set(['mcq_single', 'mcq_multi', 'true_false', 'fill_blank', 'predict_output']),
    // Their renderers show the snippet themselves (lines to pick, output to predict).
    codeInSpec: new Set(['predict_output', 'find_bug_line']),
    // Code answers are `{ files }`, saved as they are (D-063).
    draftFiles: codeFilesOfAnswer,
    answerFromDraft: (files) => ({ files }),
    // v0.3 browser drafts under `set:item` (D-063).
    loadLegacyDraft: ({ setId, itemId }) => loadLegacyDraft(`${setId}:${itemId}`, itemId),
  },
  // The learner's code runs in the browser (packages/runner, loaded with the first item that runs),
  // so the tutor may see the code and the last run, and 설정 > AI says so (D-091).
  run: { kind: 'client', useItemRuntime: useJsItemRuntime },
  CodeItemLayout: JsCodeItemLayout,
  lessonComponents: {
    RunnableExample: JsLessonExample,
    TryIt: JsLessonTryIt,
    MdnLink,
  },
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
    // Lessons end their examples with "직접 써 보기" and explain the run output.
    stepTry: '직접 해 보기',
    sectionWalkthrough: '실행 결과 해설',
  },
};

/**
 * This app's additions to the shared screens: the project unit's practice mode and the shortcuts
 * of JS-only features.
 */
export const JS_WEB_EXTENSIONS: WebKitExtensions = {
  practiceModeOverride: projectPracticeMode,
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
