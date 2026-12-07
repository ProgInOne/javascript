import type { LessonDetail } from '@proginone/shared';
import { Skeleton } from '@proginone/ui';
import type {
  CodeItemLayoutProps,
  KitRendererProps,
  LessonComponentProps,
} from '@proginone/web-kit/language';
import { ExternalLink } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { PracticeSplit } from '../features/practice/PracticeSplit.tsx';

// Components of the JS language kit (app/language.ts). The kit sits at the app root, so the heavy
// parts (the exercise renderers and editor, the lesson examples, "직접 써 보기" and the project
// workspace, all with the runner) load with the first screen that shows them, not the first load.

const ExerciseRenderer = lazy(() =>
  import('../features/practice/KitExerciseRenderer.tsx').then((m) => ({
    default: m.KitExerciseRenderer,
  })),
);
const RunnableExample = lazy(() =>
  import('../features/lesson-reader/RunnableExampleBlock.tsx').then((m) => ({
    default: m.JsRunnableExample,
  })),
);
const TryIt = lazy(() =>
  import('../features/lesson-reader/TryItSlot.tsx').then((m) => ({ default: m.JsTryIt })),
);
const Project = lazy(() =>
  import('../features/project/Project.tsx').then((m) => ({ default: m.ProjectScreen })),
);

/** `exercises.Renderer`. */
export function JsExerciseRenderer(props: KitRendererProps) {
  return (
    <Suspense fallback={<Skeleton variant="block" height={160} />}>
      <ExerciseRenderer {...props} />
    </Suspense>
  );
}

/** `lessonComponents.RunnableExample`. */
export function JsLessonExample(props: LessonComponentProps) {
  return (
    <Suspense fallback={<Skeleton variant="block" height={200} />}>
      <RunnableExample {...props} />
    </Suspense>
  );
}

/** `lessonComponents.TryIt`. */
export function JsLessonTryIt(props: LessonComponentProps) {
  return (
    <Suspense fallback={<Skeleton variant="block" height={320} />}>
      <TryIt {...props} />
    </Suspense>
  );
}

function safeHref(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

/** `lessonComponents.MdnLink`: `<MdnLink path>` → the Korean MDN page, in a new tab. */
export function MdnLink({ props: p }: LessonComponentProps) {
  const path = typeof p['path'] === 'string' ? p['path'] : '';
  const href = safeHref(`https://developer.mozilla.org/ko/docs/${path}`);
  return href ? (
    <a href={href} target="_blank" rel="noreferrer noopener" className="lesson-link">
      MDN: {path.split('/').at(-1)}
      <ExternalLink size={14} aria-hidden="true" className="ml-0.5 inline align-[-2px]" />
      <span className="sr-only">(새 탭)</span>
    </a>
  ) : null;
}

/**
 * `CodeItemLayout`: the resizable problem | work split (D-067). Web tasks get the wider work
 * column (`practice-layout--web`, app/practice-js.css).
 */
export function JsCodeItemLayout({ className, typeId, ...rest }: CodeItemLayoutProps) {
  return (
    <PracticeSplit
      {...rest}
      typeId={typeId}
      // Joined, not a template literal: the class sorter trims the space inside one.
      className={[className, typeId === 'web_task' && 'practice-layout--web']
        .filter(Boolean)
        .join(' ')}
    />
  );
}

/**
 * `extensions.practiceModeOverride`: a project unit's practice mode is its workspace
 * (content-and-exercises.md#프로젝트-단원-kind-project); with `?set=` its preparation practice runs
 * as a regular lesson set.
 */
export function projectPracticeMode(lesson: LessonDetail, setId: string | undefined) {
  return lesson.kind === 'project' && !setId ? (
    <Suspense fallback={<Skeleton variant="card" height={360} />}>
      <Project lesson={lesson} />
    </Suspense>
  ) : null;
}
