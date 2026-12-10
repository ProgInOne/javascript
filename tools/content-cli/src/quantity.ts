/**
 * This repository's FR-EX-09 settings (prd.md#문제-수량-기준,
 * content-and-exercises.md#문제-수-산정-방식). The counting and the rule code are common
 * (`@proginone/content-kit` quantity.ts); here are the family split, the category table and the
 * numbers and severities of the two families (JavaScript and HTML/CSS).
 */
import type {
  ConceptSource,
  CourseSource,
  ExerciseSource,
  LessonSource,
} from '@proginone/content-schema';
import type {
  QuantityCategory,
  QuantityLanguageKit,
  QuantityLevel,
  QuantityRange,
  QuantityRule,
} from '@proginone/content-kit';
import { ASSESSMENT_ITEM_RANGE } from '@proginone/content-kit';

/** `js`: JavaScript courses; `markup`: HTML/CSS courses (one set of targets). */
export type Family = 'js' | 'markup';

/** Base category of each exercise type. P1 types are mapped to the closest MVP category. */
const BASE_CATEGORY: Readonly<Record<string, Exclude<QuantityCategory, 'apply'>>> = {
  mcq_single: 'concept',
  mcq_multi: 'concept',
  true_false: 'concept',
  matching: 'concept',
  find_false_statement: 'concept',
  predict_output: 'code',
  fill_blank: 'code',
  parsons: 'code',
  find_bug_line: 'code',
  trace_variables: 'code',
  order_execution: 'code',
  fix_bug: 'debug',
  implement_function: 'implement',
  web_task: 'implement',
};

/** Difficulty from which implementation and debugging items count as 응용 (L4+). */
export const APPLY_MIN_DIFFICULTY = 4;

/**
 * A `web_task` whose starter is a buggy page to fix (`spec.debugging: true`) is a bug fix like
 * `fix_bug`. `find_bug_line` and `fix_bug` run without a DOM, so DOM debugging can only be a
 * `web_task` (D-069).
 */
const isWebDebugging = (ex: Pick<ExerciseSource, 'type'> & { spec?: ExerciseSource['spec'] }) =>
  ex.type === 'web_task' && ex.spec?.['debugging'] === true;

/** The category an exercise counts toward, or null for a type outside the table. */
export function categoryOf(
  ex: Pick<ExerciseSource, 'type' | 'difficulty'> & { spec?: ExerciseSource['spec'] },
): QuantityCategory | null {
  const base = isWebDebugging(ex) ? 'debug' : BASE_CATEGORY[ex.type];
  if (base === undefined) return null;
  if ((base === 'debug' || base === 'implement') && ex.difficulty >= APPLY_MIN_DIFFICULTY)
    return 'apply';
  return base;
}

/** Practice items per unit (prd.md#문제-수량-기준). */
export const UNIT_RANGES = {
  js: { core: { min: 20, max: 30 }, standard: { min: 10, max: 20 }, minor: { min: 10, max: 20 } },
  markup: { core: { min: 6, max: 12 }, standard: { min: 6, max: 12 }, minor: { min: 6, max: 12 } },
} as const satisfies Record<Family, Record<LessonSource['importance'], QuantityRange>>;

/** Practice items per primary concept, by the concept's importance. */
export const CONCEPT_MINIMUMS = {
  js: { core: 6, standard: 4, minor: 3 },
  markup: { core: 2, standard: 2, minor: 2 },
} as const satisfies Record<Family, Record<ConceptSource['importance'], number>>;

/** Target share of each category (0–1) and the allowed deviation (prd.md: ±10%p). */
export const CATEGORY_TARGETS: Record<Family, Record<QuantityCategory, QuantityRange>> = {
  js: {
    concept: { min: 0.25, max: 0.25 },
    code: { min: 0.25, max: 0.25 },
    debug: { min: 0.2, max: 0.2 },
    implement: { min: 0.2, max: 0.2 },
    apply: { min: 0.1, max: 0.1 },
  },
  markup: {
    concept: { min: 0.35, max: 0.35 },
    code: { min: 0.25, max: 0.25 },
    debug: { min: 0.1, max: 0.1 },
    implement: { min: 0.3, max: 0.3 },
    apply: { min: 0, max: 0.05 },
  },
};

/**
 * Severity of each rule. The PRD makes every JavaScript shortfall an error and every HTML/CSS
 * one a warning. A unit with more items than its range only warns (more practice never blocks a
 * build). JavaScript rules were warnings until the content met them (D-056); `type-mix` became
 * an error once the JS units met the type mix (D-069).
 */
export const QUANTITY_LEVELS: Record<Family, Record<QuantityRule, QuantityLevel>> = {
  js: {
    'unit-count': 'error',
    'unit-count-over': 'warning',
    'concept-min': 'error',
    'type-mix': 'error',
    'type-diversity': 'error',
    'assessment-coverage': 'error',
  },
  markup: {
    'unit-count': 'warning',
    'unit-count-over': 'warning',
    'concept-min': 'warning',
    'type-mix': 'warning',
    'type-diversity': 'warning',
    'assessment-coverage': 'warning',
  },
};

/** The quantity family of a course: JavaScript courses and HTML/CSS courses. */
export const familyOf = (course: CourseSource): Family =>
  course.language === 'javascript' ? 'js' : 'markup';

/** This repository's quantity and type-mix settings (`ContentLanguageKit.quantity`). */
export const javascriptQuantity: QuantityLanguageKit = {
  familyOf,
  categoryOf,
  unitRanges: UNIT_RANGES,
  conceptMinimums: CONCEPT_MINIMUMS,
  categoryTargets: CATEGORY_TARGETS,
  levels: QUANTITY_LEVELS,
  familyLabel: (family) => (family === 'js' ? 'JavaScript' : 'HTML/CSS'),
  // Only JavaScript assessments have an advised item range; markup has no assessment course.
  assessmentRange: (course) => (familyOf(course) === 'js' ? ASSESSMENT_ITEM_RANGE : null),
  // HTML/CSS `depth: core` courses are exempt from type diversity (D-028).
  exemptFromDiversity: (course) => familyOf(course) === 'markup' && course.depth === 'core',
};
