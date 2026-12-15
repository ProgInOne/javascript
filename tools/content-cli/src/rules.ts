/**
 * This repository's language rules (`ContentLanguageKit.rules`). The common checks in
 * `@proginone/content-kit` call these at the same point for every lesson:
 *
 * - CSS foundations courses may use only a small set of exercise types (D-028).
 * - Body blocks beyond `InlineExercise` are this language's: `<TryIt>` must reference an
 *   existing `usage: try` item of the lesson, each such item is used exactly once, and a lesson
 *   that introduces concepts lets the learner write one by hand at least once (D-091).
 * - `kind: project` units hold one milestone `web_task` and preparation practice
 *   (content-and-exercises.md#프로젝트-단원-kind-project).
 * - A choice explanation quotes option text, never the option IDs (`a`, `b`, …): the app shuffles
 *   choice options per attempt (`shuffle: true`) and shows them numbered 1–5.
 */
import type { ExerciseSource } from '@proginone/content-schema';
import type {
  Diagnostics,
  LanguageRules,
  LessonNodeSource,
  ProjectExercise,
  RuleContext,
} from '@proginone/content-kit';

/**
 * Exercise types a CSS course may use (D-028). CSS is foundations-only (`depth: core`) in this
 * product; production/recall types for CSS come with a dedicated CSS course later.
 */
export const CSS_EXERCISE_TYPES: ReadonlySet<string> = new Set([
  'mcq_single',
  'fill_blank',
  'web_task',
]);

/** Recommended milestone count of a project (content-and-exercises.md#프로젝트-단원-kind-project). */
export const PROJECT_MILESTONE_RANGE = { min: 3, max: 10 } as const;

/** Whether an exercise spec groups its checks into milestones (a project `web_task`). */
const hasMilestones = (spec: Record<string, unknown>) =>
  Array.isArray(spec['milestones']) && spec['milestones'].length > 0;

/**
 * The project exercise of a `kind: project` unit: the one marked `usage: project`, or else the
 * unit's only `web_task` with `milestones` (`inferred`: built as `usage: project`). Null when there
 * is none or the choice is ambiguous (`checkProjectUnit` reports why).
 */
export function projectExerciseOf(lesson: LessonNodeSource): ProjectExercise | null {
  if (lesson.meta.data.kind !== 'project') return null;
  const marked = lesson.exercises.filter((x) => x.data.usage === 'project');
  if (marked.length > 0) {
    const only = marked.length === 1 ? marked[0] : undefined;
    return only ? { exercise: only.data, inferred: false } : null;
  }
  const candidates = lesson.exercises.filter(
    (x) => x.data.type === 'web_task' && x.data.usage === 'practice' && hasMilestones(x.data.spec),
  );
  const only = candidates.length === 1 ? candidates[0] : undefined;
  return only ? { exercise: only.data, inferred: true } : null;
}

/** CSS foundations courses may use only `CSS_EXERCISE_TYPES` (D-028). */
function checkCssExercise(
  context: RuleContext,
  exercise: { file: string; data: ExerciseSource },
): void {
  if (context.course?.language !== 'css') return;
  if (CSS_EXERCISE_TYPES.has(exercise.data.type)) return;
  context.diagnostics.error(
    exercise.file,
    `CSS 과정에서는 ${[...CSS_EXERCISE_TYPES].join(', ')} 유형만 쓸 수 있습니다: ${exercise.data.type}`,
  );
}

/**
 * The lesson's "직접 써 보기" blocks (D-091): `<TryIt>` references an existing `usage: try` item
 * of the lesson, each item is used once, and a lesson that introduces concepts holds at least
 * one. (The common checks cover `<InlineExercise>`; this component is this language's.)
 */
function checkTryItBlocks(context: RuleContext, lesson: LessonNodeSource): void {
  const diag = context.diagnostics;
  const { file, data } = lesson.meta;
  const mdxFile = lesson.mdxFile;
  const byId = new Map(lesson.exercises.map((x) => [x.data.id, x] as const));
  const tryIts = context.compiled?.refs.tryIts ?? [];

  const seen = new Set<string>();
  for (const ref of tryIts) {
    if (seen.has(ref)) diag.error(mdxFile, `TryIt가 같은 문제를 두 번 씁니다: ${ref}`);
    seen.add(ref);
  }
  for (const ref of tryIts) {
    const ex = byId.get(ref)?.data;
    if (!ex) diag.error(mdxFile, `이 단원에 없는 문제입니다: ${ref}`);
    else if (ex.usage !== 'try')
      diag.error(mdxFile, `직접 써 보기(TryIt)는 usage: try 문제만 씁니다: ${ref}`);
  }
  for (const { file: exFile, data: ex } of lesson.exercises) {
    if (ex.usage === 'try' && !tryIts.includes(ex.id))
      diag.error(exFile, '본문의 TryIt이 쓰지 않는 usage: try 문제입니다');
  }
  // A lesson that introduces concepts lets the learner write them by hand at least once.
  if (
    data.kind === 'lesson' &&
    data.concepts.primary.length > 0 &&
    context.compiled !== null &&
    tryIts.length === 0
  )
    diag.error(file, '개념을 소개하는 단원에는 직접 써 보기(TryIt)가 하나 이상 있어야 합니다');
}

/**
 * Rules of a `kind: project` unit (content-and-exercises.md#프로젝트-단원-kind-project): it
 * introduces nothing, applies the concepts in `concepts.practiced`/`reviewed`, and holds one
 * project exercise — a `web_task` whose checks are grouped into `milestones`, marked
 * `usage: project` (or the unit's only milestone `web_task`). Other exercises of the unit are its
 * preparation practice (`usage: practice`, primary concept among the applied ones), served only in
 * the unit's own practice set, and the body's own check items (`usage: check`, D-091). Units of other kinds may not hold project exercises.
 */
function checkProjectUnit(lesson: LessonNodeSource, diag: Diagnostics): void {
  const { file, data } = lesson.meta;
  if (data.kind !== 'project') {
    for (const { file: exFile, data: ex } of lesson.exercises) {
      if (ex.usage === 'project')
        diag.error(exFile, 'usage: project 문제는 프로젝트(kind: project) 단원에만 둡니다');
    }
    return;
  }
  if (data.concepts.primary.length > 0)
    diag.error(
      file,
      '프로젝트는 새 개념을 소개하지 않습니다. 적용할 개념은 concepts.practiced나 reviewed에 두세요',
    );
  const applied = new Set([...data.concepts.practiced, ...data.concepts.reviewed]);
  if (applied.size === 0)
    diag.error(file, '프로젝트에는 적용할 개념(concepts.practiced 또는 reviewed)이 있어야 합니다');
  if (data.practice?.passRule)
    diag.error(file, '프로젝트는 practice.passRule을 쓰지 않습니다(모든 마일스톤 통과 = 완료)');

  const marked = lesson.exercises.filter((x) => x.data.usage === 'project');
  const project = projectExerciseOf(lesson);
  if (marked.length > 1) {
    diag.error(file, `usage: project 문제는 하나만 둘 수 있습니다(지금 ${marked.length}개)`);
  } else if (!project) {
    diag.error(
      file,
      '프로젝트 문제가 없습니다. 마일스톤(spec.milestones)이 있는 web_task 하나를 usage: project로 두세요',
    );
  } else if (project.inferred) {
    diag.warn(
      file,
      `마일스톤 웹 실습 ${project.exercise.id}을(를) 프로젝트 문제로 씁니다. usage: project로 표시하세요`,
    );
  }

  for (const { file: exFile, data: ex } of lesson.exercises) {
    if (ex.id === project?.exercise.id) continue;
    if (ex.usage === 'project') continue; // reported above (more than one)
    // Besides preparation practice, the body may hold its own check items (D-091).
    if (ex.usage !== 'practice' && ex.usage !== 'check') {
      diag.error(
        exFile,
        `프로젝트 단원의 준비 연습 문제는 usage: practice여야 합니다(지금: ${ex.usage})`,
      );
      continue;
    }
    const primary = ex.concepts.find((c) => c.weight === 1)?.id;
    if (primary !== undefined && !applied.has(primary))
      diag.error(
        exFile,
        `주 개념 ${primary}이(가) 이 프로젝트의 concepts.practiced·reviewed에 없습니다`,
      );
  }

  if (!project) return;
  const { exercise: ex } = project;
  const exFile = lesson.exercises.find((x) => x.data.id === ex.id)?.file ?? file;
  if (ex.type !== 'web_task') {
    diag.error(exFile, `프로젝트 문제는 web_task여야 합니다(지금: ${ex.type})`);
    return;
  }
  for (const c of ex.concepts) {
    if (!applied.has(c.id))
      diag.error(exFile, `개념 ${c.id}이(가) 이 프로젝트의 concepts.practiced·reviewed에 없습니다`);
  }
  const spec = ex.spec as {
    focus?: unknown;
    checks?: { id?: unknown }[];
    milestones?: { checks?: unknown[] }[];
  };
  const milestones = Array.isArray(spec.milestones) ? spec.milestones : [];
  if (milestones.length === 0) {
    diag.error(exFile, '프로젝트 문제에는 spec.milestones(마일스톤)가 있어야 합니다');
    return;
  }
  const { min, max } = PROJECT_MILESTONE_RANGE;
  if (milestones.length < min || milestones.length > max)
    diag.warn(exFile, `마일스톤은 ${min}~${max}개를 권장합니다(지금 ${milestones.length}개)`);
  if (spec.focus !== 'project')
    diag.warn(exFile, 'spec.focus는 project를 권장합니다(프로젝트 화면의 체크 기본값)');
  const grouped = new Set(milestones.flatMap((m) => (Array.isArray(m.checks) ? m.checks : [])));
  const loose = (Array.isArray(spec.checks) ? spec.checks : [])
    .map((c) => c.id)
    .filter((id): id is string => typeof id === 'string' && !grouped.has(id));
  if (loose.length > 0)
    diag.warn(
      exFile,
      `마일스톤에 속하지 않은 체크가 있습니다: ${loose.join(', ')} (완료 조건에는 들어가지만 진행 표시에 보이지 않습니다)`,
    );
}

/** Choice types whose options are shuffled and shown numbered (1–5), never by option ID. */
const CHOICE_TYPES: ReadonlySet<string> = new Set(['mcq_single', 'mcq_multi']);

const stripCode = (text: string) => text.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`]*`/g, ' ');

/** Ways a choice explanation names an option by its ID (not its text). */
const OPTION_ID_REF_PATTERNS: readonly RegExp[] = [
  // "정답은 **a, b, e**예요"
  /정답[은]?\s*[:：]?\s*\*{0,2}\s*([a-f])(?![A-Za-z0-9_])/g,
  // "- a: …", "- a (오답): …", "**a**: …"
  /^[ \t]*(?:[-*][ \t]+)?(?:\*\*)?([a-f])(?:\*\*)?[ \t]*(?:[:：]|\(오답\)|\(정답\))/gm,
  // "19 이상(a)"
  /\(([a-f])\)/g,
  // "a는 틀렸어요", "e가 오답"
  /(?<![A-Za-z0-9_])([a-f])(?:는|가|은)\s*(?:틀|아니|오답|정답)/g,
  // "a를 골랐다면", "b를 놓쳤다면"
  /(?<![A-Za-z0-9_])([a-f])를\s*(?:골랐|놓쳤|고르)/g,
];

/** Option IDs the explanation refers to by ID (only IDs the exercise actually has). */
export function choiceOptionRefs(explanation: string, optionIds: ReadonlySet<string>): string[] {
  const text = stripCode(explanation);
  const refs = new Set<string>();
  for (const pattern of OPTION_ID_REF_PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      const id = match[1];
      if (id !== undefined && optionIds.has(id)) refs.add(id);
    }
  }
  return [...refs].sort();
}

/**
 * Choice explanations must quote the option text: options are shuffled per attempt
 * (`shuffle: true`, seed = practice set item ID) and shown numbered 1–5, so the authored IDs
 * (`a`, `b`, …) and their order never match the screen.
 */
function checkExplanationOptionRefs(
  context: RuleContext,
  exercise: { file: string; data: ExerciseSource },
): void {
  if (!CHOICE_TYPES.has(exercise.data.type)) return;
  const spec = exercise.data.spec as { options?: unknown } | null;
  const options = spec?.options;
  if (!Array.isArray(options)) return;
  const ids = new Set<string>();
  for (const option of options) {
    if (option && typeof option === 'object') {
      const id = (option as { id?: unknown }).id;
      if (typeof id === 'string') ids.add(id);
    }
  }
  const explanation = exercise.data.explanation;
  if (typeof explanation !== 'string' || explanation === '') return;
  const refs = choiceOptionRefs(explanation, ids);
  if (refs.length > 0)
    context.diagnostics.warn(
      exercise.file,
      `해설이 선택지 ID(${refs.join(', ')})를 가리킵니다. 선택지는 시도마다 섞여 번호(1~5)로 보이므로 해설에서는 선택지 문구를 인용하세요`,
    );
}

/** This repository's language rules (`ContentLanguageKit.rules`). */
export const jsRules: LanguageRules = {
  exercise(context, _lesson, exercise) {
    checkCssExercise(context, exercise);
    checkExplanationOptionRefs(context, exercise);
  },
  lesson(context, lesson) {
    checkTryItBlocks(context, lesson);
    checkProjectUnit(lesson, context.diagnostics);
  },
};
