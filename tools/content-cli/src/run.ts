/**
 * This repository's execution-verification tasks (`ContentLanguageKit.run`). The order — collect
 * → run concurrently → write answer keys → recheck, and `--frozen` — is `@proginone/content-kit`
 * run-check.ts; here are the items and what a run means: every exercise and lesson example
 * (drafts included: verification comes before review) and every pooled template variant.
 */
import { variantAsExercise, type CheckResult, type RunTask } from '@proginone/content-kit';
import { collectExamples, verifyExample, verifyExercise, type PlanRunner } from './verify/cases.ts';

/** The verification tasks of the first error-free check, in author-facing order. */
export function runTasks(runner: PlanRunner) {
  return (result: CheckResult, _root: string): RunTask[] => {
    const tasks: RunTask[] = [];
    for (const course of result.source.courses) {
      for (const lesson of course.modules.flatMap((m) => m.lessons)) {
        const lessonId = lesson.meta.data.id;
        for (const example of collectExamples(result.lessons.get(lessonId)?.tree ?? [])) {
          tasks.push({
            kind: 'example',
            id: `${lessonId}#${example.id}`,
            file: lesson.mdxFile,
            type: 'RunnableExample',
            verify: () => verifyExample(example, runner),
          });
        }
        for (const { file, data } of lesson.exercises) {
          tasks.push({
            kind: 'exercise',
            id: data.id,
            file,
            type: data.type,
            spec: data.spec,
            verify: () => verifyExercise(data, runner),
          });
        }
      }
    }
    // Every pooled sample variant of every template runs like an authored exercise (D-056).
    for (const tpl of result.templates) {
      for (const variant of tpl.variants) {
        tasks.push({
          kind: 'template',
          id: variant.variantId,
          file: tpl.file,
          type: tpl.source.type,
          spec: variant.spec,
          verify: () => verifyExercise(variantAsExercise(tpl.source, variant), runner),
        });
      }
    }
    return tasks;
  };
}
