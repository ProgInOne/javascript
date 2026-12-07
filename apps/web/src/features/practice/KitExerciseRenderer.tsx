import { ExerciseRenderer, type ExerciseRendererProps } from '@proginone/exercise-kit-ui';
import type { KitRendererProps } from '@proginone/web-kit/language';

/**
 * `exercises.Renderer` of the JS language kit (loaded lazily, app/language-parts.tsx). The shared
 * practice item passes back the exercise this app parsed, the answer it started from
 * `initialAnswer`, and the runtime props of `useJsItemRuntime`, so the props are this app's own.
 */
export function KitExerciseRenderer(props: KitRendererProps) {
  return <ExerciseRenderer {...(props as unknown as ExerciseRendererProps)} />;
}
