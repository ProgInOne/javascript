import { instantiateTemplate, sampleSeeds } from '@proginone/exercise-kit';
import { describe, expect, it } from 'vitest';
import { javascriptTemplateEngine, javascriptTemplates, TEMPLATE_TYPES } from './templates.ts';

const SOURCE = {
  id: 'js-basics.start.first-program.t.log',
  type: 'mcq_single',
  params: { a: { kind: 'choice', values: ['x', 'y'] } },
  render: { prompt: '{{a}}를 출력하는 코드는?', code: 'console.log("{{a}}");' },
  spec: {
    options: [
      { id: 'a', text: '{{a}}' },
      { id: 'b', text: 'z' },
      { id: 'c', text: 'w' },
    ],
    correct: 'a',
  },
};

describe('javascriptTemplateEngine', () => {
  it('round-trips the 64-bit sample seeds, so variant IDs match the engine', () => {
    const parsed = javascriptTemplateEngine.parseTemplate(SOURCE);
    const seeds = sampleSeeds(SOURCE.id, 5);
    const tokens = javascriptTemplateEngine.sampleSeeds(SOURCE.id, 5);
    expect(tokens).toHaveLength(seeds.length);
    tokens.forEach((token, i) => {
      const seed = seeds[i];
      if (seed === undefined) throw new Error('missing seed');
      const instance = javascriptTemplateEngine.instantiateTemplate(parsed, token);
      const direct = instantiateTemplate(SOURCE, seed);
      expect(instance.variantId).toBe(direct.variantId);
      expect(instance.render).toEqual(direct.render);
    });
  });

  it('reports engine errors with their details', () => {
    let thrown: unknown;
    try {
      javascriptTemplateEngine.parseTemplate({ id: 'not-a-template' });
    } catch (error) {
      thrown = error;
    }
    expect(javascriptTemplateEngine.isEngineError(thrown)).toBe(true);
    expect(javascriptTemplateEngine.errorDetails?.(thrown).length).toBeGreaterThan(0);
  });

  it('allows templates only for JavaScript and the exercise-kit types', () => {
    expect(javascriptTemplates.languages).toEqual(['javascript']);
    expect(javascriptTemplates.types).toBe(TEMPLATE_TYPES);
    expect(TEMPLATE_TYPES.has('implement_function')).toBe(true);
    expect(TEMPLATE_TYPES.has('web_task')).toBe(false);
  });
});
