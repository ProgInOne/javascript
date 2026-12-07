// JS exercise types. The shared screens get them through `WebLanguageKit.exercises` (app/language.ts:
// `typeLabels`, `codeTypes`); "직접 써 보기" and the item runtime read them here.

export const TYPE_LABELS: Readonly<Record<string, string>> = {
  mcq_single: '객관식',
  mcq_multi: '복수 선택',
  true_false: '참/거짓',
  fill_blank: '빈칸 채우기',
  predict_output: '실행 결과 예측',
  parsons: '코드 순서 배열',
  find_bug_line: '오류 줄 찾기',
  implement_function: '함수 구현',
  fix_bug: '버그 수정',
  web_task: '웹 실습',
};

/** Types worked on in the editor (two-column layout, drafts, confidence on the first submission only). */
export const CODE_TYPES = new Set(['implement_function', 'fix_bug', 'web_task']);
