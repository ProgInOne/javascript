import type { CourseSource } from '@proginone/content-schema';
import { ASSESSMENT_ITEM_RANGE } from '@proginone/content-kit';
import { describe, expect, it } from 'vitest';
import {
  categoryOf,
  CONCEPT_MINIMUMS,
  javascriptQuantity,
  QUANTITY_LEVELS,
  UNIT_RANGES,
} from './quantity.ts';

const course = (language: string, depth?: string) =>
  ({ language, ...(depth === undefined ? {} : { depth }) }) as unknown as CourseSource;

describe('categoryOf', () => {
  it('maps types to the PRD categories and L4+ implementation/debugging to 응용', () => {
    expect(categoryOf({ type: 'mcq_multi', difficulty: 5 })).toBe('concept');
    expect(categoryOf({ type: 'find_bug_line', difficulty: 4 })).toBe('code');
    expect(categoryOf({ type: 'fix_bug', difficulty: 3 })).toBe('debug');
    expect(categoryOf({ type: 'fix_bug', difficulty: 4 })).toBe('apply');
    expect(categoryOf({ type: 'web_task', difficulty: 2 })).toBe('implement');
    expect(categoryOf({ type: 'web_task', difficulty: 5 })).toBe('apply');
    expect(categoryOf({ type: 'explain_code', difficulty: 2 })).toBeNull();
  });

  it('counts a web_task with a buggy starter page as 디버깅 (D-069)', () => {
    const web = (spec: Record<string, unknown>, difficulty = 3) => ({
      type: 'web_task',
      difficulty,
      spec,
    });
    expect(categoryOf(web({ focus: 'dom', debugging: true }))).toBe('debug');
    expect(categoryOf(web({ focus: 'dom', debugging: true }, 4))).toBe('apply');
    expect(categoryOf(web({ focus: 'dom', debugging: false }))).toBe('implement');
    expect(categoryOf(web({ focus: 'dom' }))).toBe('implement');
    // Only web_task: other types keep their category whatever the spec says.
    expect(
      categoryOf({ type: 'implement_function', difficulty: 2, spec: { debugging: true } }),
    ).toBe('implement');
  });
});

describe('javascriptQuantity', () => {
  it('makes every JS shortfall an error and HTML/CSS rules warnings (D-056, D-069)', () => {
    expect(QUANTITY_LEVELS.js).toEqual({
      'unit-count': 'error',
      'unit-count-over': 'warning',
      'concept-min': 'error',
      'type-mix': 'error',
      'type-diversity': 'error',
      'assessment-coverage': 'error',
    });
    expect(new Set(Object.values(QUANTITY_LEVELS.markup))).toEqual(new Set(['warning']));
    expect(javascriptQuantity.levels).toBe(QUANTITY_LEVELS);
  });

  it('groups JavaScript courses apart from HTML/CSS and labels both', () => {
    expect(javascriptQuantity.familyOf(course('javascript'))).toBe('js');
    expect(javascriptQuantity.familyOf(course('html'))).toBe('markup');
    expect(javascriptQuantity.familyOf(course('css'))).toBe('markup');
    expect(javascriptQuantity.familyLabel('js')).toBe('JavaScript');
    expect(javascriptQuantity.familyLabel('markup')).toBe('HTML/CSS');
  });

  it('uses the JavaScript numbers for JS and the markup numbers for HTML/CSS', () => {
    expect(javascriptQuantity.unitRanges['js']?.core).toEqual({ min: 20, max: 30 });
    expect(javascriptQuantity.unitRanges['markup']?.core).toEqual({ min: 6, max: 12 });
    expect(CONCEPT_MINIMUMS.js.core).toBe(6);
    expect(CONCEPT_MINIMUMS.markup.core).toBe(2);
    expect(javascriptQuantity.categoryTargets['js']?.apply).toEqual({ min: 0.1, max: 0.1 });
  });

  it('advises an assessment item range for JavaScript only (D-070)', () => {
    expect(javascriptQuantity.assessmentRange?.(course('javascript'))).toEqual(
      ASSESSMENT_ITEM_RANGE,
    );
    expect(javascriptQuantity.assessmentRange?.(course('html'))).toBeNull();
  });

  it('exempts HTML/CSS core-depth courses from type diversity (D-028)', () => {
    expect(javascriptQuantity.exemptFromDiversity?.(course('css', 'core'))).toBe(true);
    expect(javascriptQuantity.exemptFromDiversity?.(course('css', 'full'))).toBe(false);
    expect(javascriptQuantity.exemptFromDiversity?.(course('javascript', 'core'))).toBe(false);
  });

  it('keeps the PRD unit ranges', () => {
    expect(UNIT_RANGES.js).toEqual({
      core: { min: 20, max: 30 },
      standard: { min: 10, max: 20 },
      minor: { min: 10, max: 20 },
    });
  });
});
