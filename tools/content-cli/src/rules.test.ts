import { checkContent } from '@proginone/content-kit';
import { describe, expect, it } from 'vitest';
import { JAVASCRIPT_LANGUAGE } from './language.ts';
import {
  CHECK,
  CHECK_YAML,
  EXERCISE,
  EXERCISE_YAML,
  FIXTURE_BLOCKS,
  LESSON_MDX,
  LESSON_YAML,
  lessonMdx,
  PROJECT,
  PROJECT_EXERCISE_YAML,
  PROJECT_YAML,
  TRY,
  TRY_YAML,
  withProject,
  writeContent,
} from './test/fixture.ts';

type Files = Record<string, unknown>;
const check = (patch: (f: Files) => void) =>
  checkContent(writeContent(patch), { language: JAVASCRIPT_LANGUAGE });
const messages = (patch: (f: Files) => void) =>
  check(patch)
    .diagnostics.items.map((d) => `${d.level} ${d.file} ${d.message}`)
    .join('\n');
const obj = (files: Files, key: string) => files[key] as Record<string, unknown>;

describe('language rules: lesson blocks', () => {
  it('passes a valid content tree', () => {
    const { diagnostics, lessons } = check(() => undefined);
    expect(diagnostics.items).toEqual([]);
    expect(lessons.get('js-basics.start.first-program')?.sections).toHaveLength(12);
  });

  it.each<[string, (f: Files) => void, string]>([
    [
      'inline check on a practice item (D-091)',
      (f) => {
        f[LESSON_MDX] = lessonMdx({
          ...FIXTURE_BLOCKS,
          check: `<InlineExercise ref="${CHECK}" />\n\n<InlineExercise ref="${EXERCISE}" />`,
        });
      },
      'usage: check 문제만 씁니다',
    ],
    [
      'check item the body never uses',
      (f) => {
        f[LESSON_MDX] = lessonMdx({ ...FIXTURE_BLOCKS, check: '확인.' });
      },
      'InlineExercise가 쓰지 않는 usage: check 문제',
    ],
    [
      'check item that needs a run',
      (f) => {
        obj(f, CHECK_YAML)['type'] = 'implement_function';
      },
      '실행 없이 채점하는',
    ],
    [
      'TryIt on a non-try item',
      (f) => {
        f[LESSON_MDX] = lessonMdx({
          ...FIXTURE_BLOCKS,
          walkthrough: `<TryIt ref="${TRY}" />\n\n<TryIt ref="${EXERCISE}" />`,
        });
      },
      'usage: try 문제만 씁니다',
    ],
    [
      'try task with a choice type',
      (f) => {
        obj(f, TRY_YAML)['type'] = 'mcq_single';
      },
      'usage: try 문제는 web_task, implement_function, fix_bug 유형만',
    ],
    [
      'try task the body never uses',
      (f) => {
        f[LESSON_MDX] = lessonMdx({ check: FIXTURE_BLOCKS.check });
      },
      '본문의 TryIt이 쓰지 않는 usage: try 문제',
    ],
    [
      'lesson without a TryIt',
      (f) => {
        f[LESSON_MDX] = lessonMdx({ check: FIXTURE_BLOCKS.check });
        f[TRY_YAML] = undefined;
      },
      '직접 써 보기(TryIt)가 하나 이상',
    ],
    [
      'the same TryIt twice',
      (f) => {
        f[LESSON_MDX] = lessonMdx({
          ...FIXTURE_BLOCKS,
          walkthrough: `<TryIt ref="${TRY}" />\n\n<TryIt ref="${TRY}" />`,
        });
      },
      'TryIt가 같은 문제를 두 번',
    ],
    [
      'TryIt of another lesson',
      (f) => {
        f[LESSON_MDX] = lessonMdx({
          ...FIXTURE_BLOCKS,
          walkthrough: '<TryIt ref="a.b.c.d" />',
        });
      },
      '이 단원에 없는 문제입니다: a.b.c.d',
    ],
    [
      'type outside the CSS allowlist',
      (f) => {
        obj(f, 'courses/js-basics/course.yaml')['language'] = 'css';
        obj(f, EXERCISE_YAML)['type'] = 'predict_output';
      },
      'CSS 과정에서는 mcq_single, fill_blank, web_task 유형만',
    ],
  ])('reports %s', (_, patch, expected) => {
    expect(messages(patch)).toContain(expected);
  });
});

describe('language rules: project units', () => {
  const errorsOf = (patch: (f: Files) => void) =>
    checkContent(
      writeContent((f) => {
        withProject(f);
        patch(f);
      }),
      { language: JAVASCRIPT_LANGUAGE },
    )
      .diagnostics.items.filter((d) => d.level === 'error')
      .map((d) => d.message)
      .join('\n');
  const spec = (f: Files) => obj(obj(f, PROJECT_EXERCISE_YAML), 'spec');
  const PREP_YAML = PROJECT_EXERCISE_YAML.replace('001-project', '002-prep');
  const prep = () => ({
    id: `${PROJECT}.mcq-prep`,
    type: 'mcq_single',
    difficulty: 2,
    concepts: [{ id: 'js.basics.console-log', weight: 1 }],
    estimatedSeconds: 40,
    prompt: '무엇을 출력하나요?',
    spec: {
      options: [
        { id: 'a', text: '콘솔에 출력한다' },
        { id: 'b', text: '값을 저장한다' },
        { id: 'c', text: '함수를 끝낸다' },
      ],
      correct: 'a',
    },
    hints: ['a', 'b', 'c'],
    explanation: '출력합니다.',
    review: { status: 'approved', draftedBy: 'ai:claude', reviewedBy: 'ai:reviewer' },
  });

  it('accepts a project unit with one milestone web_task and preparation practice', () => {
    const { diagnostics } = checkContent(
      writeContent((f) => {
        withProject(f);
        f[PREP_YAML] = prep();
      }),
      { language: JAVASCRIPT_LANGUAGE },
    );
    expect(diagnostics.items).toEqual([]);
  });

  it('takes the only milestone web_task as the project exercise when it is not marked', () => {
    const { diagnostics } = checkContent(
      writeContent((f) => {
        withProject(f);
        delete obj(f, PROJECT_EXERCISE_YAML)['usage'];
        f[PREP_YAML] = prep();
      }),
      { language: JAVASCRIPT_LANGUAGE },
    );
    expect(diagnostics.items.map((d) => `${d.level} ${d.message}`)).toEqual([
      `warning 마일스톤 웹 실습 ${PROJECT}.build을(를) 프로젝트 문제로 씁니다. usage: project로 표시하세요`,
    ]);
  });

  it.each<[string, (f: Files) => void, string]>([
    [
      'introduced concepts',
      (f) => {
        obj(f, PROJECT_YAML)['concepts'] = { primary: ['js.basics.statement'] };
        obj(f, LESSON_YAML)['concepts'] = { primary: ['js.basics.console-log'] };
      },
      '프로젝트는 새 개념을 소개하지 않습니다',
    ],
    [
      'no applied concepts',
      (f) => {
        obj(f, PROJECT_YAML)['concepts'] = {};
      },
      '적용할 개념(concepts.practiced 또는 reviewed)',
    ],
    [
      'a pass rule',
      (f) => {
        obj(f, PROJECT_YAML)['practice'] = { targetCount: 1, passRule: { minCorrect: 0.5 } };
      },
      'practice.passRule을 쓰지 않습니다',
    ],
    [
      'two project exercises',
      (f) => {
        f[PREP_YAML] = { ...obj(f, PROJECT_EXERCISE_YAML), id: `${PROJECT}.build-2` };
      },
      'usage: project 문제는 하나만',
    ],
    [
      'two unmarked milestone web_tasks',
      (f) => {
        obj(f, PROJECT_EXERCISE_YAML)['usage'] = 'practice';
        f[PREP_YAML] = { ...obj(f, PROJECT_EXERCISE_YAML), id: `${PROJECT}.build-2` };
      },
      '프로젝트 문제가 없습니다',
    ],
    [
      'a preparation item of another usage',
      (f) => {
        f[PREP_YAML] = { ...prep(), usage: 'remedial' };
      },
      '준비 연습 문제는 usage: practice여야 합니다',
    ],
    [
      'a preparation item outside the applied concepts',
      (f) => {
        obj(f, PROJECT_YAML)['concepts'] = { practiced: ['js.basics.console-log'] };
        obj(f, PROJECT_EXERCISE_YAML)['concepts'] = [{ id: 'js.basics.console-log', weight: 1 }];
        f[PREP_YAML] = { ...prep(), concepts: [{ id: 'js.basics.statement', weight: 1 }] };
      },
      '주 개념 js.basics.statement이(가) 이 프로젝트의 concepts.practiced·reviewed에 없습니다',
    ],
    [
      'another type',
      (f) => {
        obj(f, PROJECT_EXERCISE_YAML)['type'] = 'implement_function';
      },
      '프로젝트 문제는 web_task여야 합니다',
    ],
    [
      'no milestones',
      (f) => {
        delete spec(f)['milestones'];
      },
      'spec.milestones(마일스톤)가 있어야 합니다',
    ],
    [
      'a concept outside the unit',
      (f) => {
        obj(f, PROJECT_YAML)['concepts'] = { practiced: ['js.basics.console-log'] };
      },
      '개념 js.basics.statement이(가) 이 프로젝트의 concepts.practiced·reviewed에 없습니다',
    ],
    [
      'a project item in a regular lesson',
      (f) => {
        obj(f, EXERCISE_YAML)['usage'] = 'project';
      },
      '프로젝트(kind: project) 단원에만',
    ],
    [
      'two projects in a module',
      (f) => {
        obj(f, LESSON_YAML)['kind'] = 'project';
      },
      '프로젝트 단원은 모듈에 하나만',
    ],
  ])('reports %s', (_, patch, expected) => {
    expect(errorsOf(patch)).toContain(expected);
  });

  it('warns about the milestone count, the focus and checks outside milestones', () => {
    const warnings = checkContent(
      writeContent((f) => {
        withProject(f);
        const s = spec(f);
        s['focus'] = 'html';
        s['milestones'] = [{ id: 'm1', title: '제목', checks: ['has-title'] }];
      }),
      { language: JAVASCRIPT_LANGUAGE },
    )
      .diagnostics.items.filter((d) => d.level === 'warning')
      .map((d) => d.message);
    expect(warnings).toEqual([
      '마일스톤은 3~10개를 권장합니다(지금 1개)',
      'spec.focus는 project를 권장합니다(프로젝트 화면의 체크 기본값)',
      '마일스톤에 속하지 않은 체크가 있습니다: has-list, has-note (완료 조건에는 들어가지만 진행 표시에 보이지 않습니다)',
    ]);
  });
});

describe('language rules: choice explanations', () => {
  const warningsFor = (explanation: string) =>
    checkContent(
      writeContent((f) => {
        obj(f, EXERCISE_YAML)['explanation'] = explanation;
      }),
      { language: JAVASCRIPT_LANGUAGE },
    )
      .diagnostics.items.filter((d) => d.level === 'warning' && d.message.includes('선택지 ID'))
      .map((d) => d.message);

  it('warns when an explanation refers to option IDs', () => {
    const warnings = warningsFor('정답은 **a**예요.\n\n- a: 콘솔에 출력해요.\n- b: 값만 저장해요.');
    expect(warnings).toEqual([expect.stringContaining('선택지 ID(a, b)')]);
  });

  it('warns on parenthesized option labels and wrong-option mentions', () => {
    expect(warningsFor('정답은 콘솔에 출력한다(a)예요.')).toEqual([
      expect.stringContaining('선택지 ID(a)'),
    ]);
    expect(warningsFor('정답은 콘솔이다. c는 틀렸어요.')).toEqual([
      expect.stringContaining('선택지 ID(c)'),
    ]);
  });

  it('accepts explanations that quote the option text', () => {
    expect(
      warningsFor('정답은 **콘솔에 출력한다**예요.\n\n- **값을 저장한다**: 저장만 해요.'),
    ).toEqual([]);
  });

  it('ignores letters inside code and tables', () => {
    expect(warningsFor('| 글자 | a | b |\n\n`a`와 `b`는 코드예요.')).toEqual([]);
  });

  it('ignores letters that are not option IDs of the exercise', () => {
    expect(warningsFor('정답은 **d**예요.')).toEqual([]);
  });
});
