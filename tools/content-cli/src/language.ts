/**
 * This repository's `ContentLanguageKit` (`@proginone/content-kit` language.ts): what the common
 * content tooling cannot decide on its own. Everything else — reading, checks, build, answer-key
 * stores, MDX parsing, diagrams, verification order, templates, quantity rules, the report — is
 * common. The pieces here are the JavaScript/HTML/CSS language kit: schemas, exercise-type
 * operations, usage rules, MDX components, language rules, project units, template engine,
 * quantity settings and (for `check --run`) the verification tasks.
 */
import type { ExerciseSource } from '@proginone/content-schema';
import {
  STORE_VERSION,
  type ComponentSpec,
  type ContentLanguageKit,
  type MdxLanguageKit,
  type PropType,
} from '@proginone/content-kit';
import { exerciseKit } from './kit.ts';
import { javascriptQuantity } from './quantity.ts';
import { jsRules, projectExerciseOf } from './rules.ts';
import { runTasks } from './run.ts';
import { docUrlOf, jsConceptsFileSchema, jsCourseSchema } from './schema.ts';
import { javascriptTemplates } from './templates.ts';
import type { PlanRunner } from './verify/cases.ts';

const s = { type: 'string' } as const;
const req = <T extends { type: PropType }>(p: T) => ({ ...p, required: true });

/**
 * Types a `usage: check` item may use: the short types the lesson body answers in place
 * (ui-ux.md 읽기 모드). `fill_blank` only in its text mode (the code mode needs a run).
 */
export const CHECK_EXERCISE_TYPES: ReadonlySet<string> = new Set([
  'mcq_single',
  'mcq_multi',
  'true_false',
  'fill_blank',
  'predict_output',
]);

/** Types a `usage: try` item may use: code the learner writes and runs in the body (D-091). */
export const TRY_EXERCISE_TYPES: ReadonlySet<string> = new Set([
  'web_task',
  'implement_function',
  'fix_bug',
]);

/**
 * Whether an exercise may carry the given usage. A check item is answered in place, so it uses
 * only the short types (a fill_blank in code mode needs a run); a try item is written and run by
 * the learner.
 */
const usageAllows = (usage: ExerciseSource['usage'], exercise: ExerciseSource): boolean => {
  if (usage === 'check') {
    const spec = exercise.spec as { mode?: unknown } | null;
    return (
      CHECK_EXERCISE_TYPES.has(exercise.type) &&
      !(exercise.type === 'fill_blank' && spec?.mode === 'code')
    );
  }
  if (usage === 'try') return TRY_EXERCISE_TYPES.has(exercise.type);
  return true;
};

/** The MDX components this repository adds on top of the common set. */
const components: Record<string, ComponentSpec> = {
  RunnableExample: {
    codeChild: true,
    codeOptionalProp: 'src',
    props: {
      id: req(s),
      lang: req({ type: ['js', 'html', 'css', 'web'] }),
      predict: { type: 'boolean' },
      predictKind: { type: ['console', 'value', 'choice'] },
      editable: { type: 'boolean' },
      expectError: { type: 'boolean' },
      concepts: { type: 'string[]' },
      highlight: s,
      src: s,
    },
  },
  TryIt: { props: { ref: req(s) } },
  ValueTrace: { props: { code: req(s), vars: req({ type: 'string[]' }) } },
  MdnLink: { props: { path: req(s) } },
};

/** References of this repository's components (`CompiledLesson.refs`). */
export const JAVASCRIPT_MDX: MdxLanguageKit = {
  components,
  refs: {
    TryIt: ({ props }) =>
      typeof props['ref'] === 'string' ? { refs: { tryIts: [props['ref']] } } : {},
    RunnableExample: ({ props }) => ({
      refs: {
        ...(typeof props['id'] === 'string' ? { examples: [props['id']] } : {}),
        ...(Array.isArray(props['concepts']) ? { concepts: props['concepts'] } : {}),
      },
    }),
  },
};

/**
 * The fields that determine a `predict_output` answer key, with defaults. Hints, explanations and
 * misconception maps can change without a new run; `STORE_VERSION` bumps every stored key.
 */
const expectationInput = (spec: Readonly<Record<string, unknown>>): Record<string, unknown> => ({
  v: STORE_VERSION,
  lang: spec['lang'] ?? 'js',
  code: spec['code'] ?? null,
  answerKind: spec['answerKind'] ?? null,
  expression: spec['expression'] ?? null,
  choices: spec['choices'] ?? null,
});

/** This repository's language kit, without `check --run`'s tasks. */
export const JAVASCRIPT_LANGUAGE: ContentLanguageKit = {
  courseSchema: jsCourseSchema,
  conceptsSchema: jsConceptsFileSchema,
  docUrlOf,
  exercises: exerciseKit,
  usageTypes: {
    check: [...CHECK_EXERCISE_TYPES],
    try: [...TRY_EXERCISE_TYPES],
  },
  usageAllows,
  expectationInput,
  mdx: JAVASCRIPT_MDX,
  rules: jsRules,
  projectExerciseOf,
  templates: javascriptTemplates,
  quantity: javascriptQuantity,
};

/** The same kit with the verification tasks of `content-cli check --run`. */
export const javascriptLanguageWithRun = (runner: PlanRunner): ContentLanguageKit => ({
  ...JAVASCRIPT_LANGUAGE,
  run: { tasks: runTasks(runner) },
});
