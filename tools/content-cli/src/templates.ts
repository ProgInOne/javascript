/**
 * This repository's parametric-template settings (`ContentLanguageKit.templates`). The checks,
 * the sample-variant pool and `check --run` of template variants are common
 * (`@proginone/content-kit` templates.ts); here are the allowed course languages, the exercise
 * types a template may produce and the engine from `@proginone/exercise-kit`.
 */
import type { TemplateEngine, TemplateLanguageKit } from '@proginone/content-kit';
import {
  ExerciseKitError,
  instantiateTemplate,
  paramSpaceSize,
  parseTemplate,
  sampleSeeds,
  type ExerciseTemplate,
} from '@proginone/exercise-kit';

/** Exercise types a template may produce. Project milestones stay authored. */
export const TEMPLATE_TYPES: ReadonlySet<string> = new Set([
  'mcq_single',
  'mcq_multi',
  'true_false',
  'fill_blank',
  'predict_output',
  'parsons',
  'find_bug_line',
  'implement_function',
  'fix_bug',
]);

/**
 * The exercise kit's engine behind `TemplateEngine`. Both sides keep the 64-bit seed as
 * `bigint` (content-kit 0.13.0), so sample seeds reach the engine unchanged and every variant
 * ID, expectation hash and `content.db` row stays the same.
 */
export const javascriptTemplateEngine: TemplateEngine = {
  parseTemplate: (source) => parseTemplate(source),
  instantiateTemplate: (template, seed) => instantiateTemplate(template, seed),
  paramSpaceSize: (params) => paramSpaceSize((params as ExerciseTemplate).params),
  sampleSeeds: (id, sampleSize) => sampleSeeds(id, sampleSize),
  isEngineError: (error) => error instanceof ExerciseKitError,
  errorDetails: (error) => (error instanceof ExerciseKitError ? [...error.details] : []),
};

/** Templates are JavaScript-only (their types are the JS exercise kit's). */
export const javascriptTemplates: TemplateLanguageKit = {
  languages: ['javascript'],
  types: TEMPLATE_TYPES,
  engine: javascriptTemplateEngine,
};
