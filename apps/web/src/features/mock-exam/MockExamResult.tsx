import type { MockExam, MockExamResult, MockExamResultItem } from '@proginone/shared';
import { Badge, type BadgeVariant } from '@proginone/ui';
import { useTypeLabel } from '@proginone/web-kit/language';
import { Markdown } from '@proginone/web-kit/practice/Markdown';
import { ExerciseCode, ReportButton, SolutionContent } from '@proginone/web-kit/practice/parts';
import { Link } from '@tanstack/react-router';
import { Check, Minus, X } from 'lucide-react';
import { elapsedText } from './format.ts';

const OUTCOME: Readonly<
  Record<
    'correct' | 'wrong' | 'unanswered',
    { variant: BadgeVariant; label: string; Icon: typeof Check }
  >
> = {
  correct: { variant: 'success', label: '정답', Icon: Check },
  wrong: { variant: 'error', label: '오답', Icon: X },
  unanswered: { variant: 'neutral', label: '미답', Icon: Minus },
};

const outcomeOf = (item: MockExamResultItem) => {
  if (item.status === 'unanswered') return OUTCOME.unanswered;
  return item.correct ? OUTCOME.correct : OUTCOME.wrong;
};

/** Result screen of a completed mock exam (D-104): score, concepts, per-item review. */
export function MockExamResultView({ exam, result }: { exam: MockExam; result: MockExamResult }) {
  const typeLabel = useTypeLabel();
  return (
    <section className="assessment-result" aria-labelledby="mock-result-title">
      <p className="m-0 text-fg-tertiary type-small">{exam.title} · AI 생성 모의고사</p>
      <h1 id="mock-result-title" className="assessment-result__title">
        모의고사를 마쳤어요
      </h1>
      <p className="assessment-result__score">
        <strong>
          {result.total}문항 중 {result.correctCount}문항 정답
        </strong>{' '}
        ({Math.round(result.score)}점) ·{' '}
        <span className="text-fg-secondary">걸린 시간 {elapsedText(result.elapsedMs)}</span>
        {result.timedOut && (
          <>
            {' '}
            <Badge variant="warning">시간 초과로 자동 제출</Badge>
          </>
        )}
      </p>
      <p className="m-0 text-fg-secondary type-small">
        모의고사 결과는 숙련도·복습 일정·단원 진도에 반영되지 않아요. 틀린 문제는 오답 노트에도
        남아요.
      </p>

      {result.concepts.length > 0 && (
        <div className="assessment-result__block">
          <h2 className="assessment-result__subtitle">개념별 결과</h2>
          <ul className="assessment-result__concepts">
            {result.concepts.map((c) => (
              <li key={c.conceptId} data-missed={c.correct < c.total ? '' : undefined}>
                <span>{c.title}</span>
                <span className="tabular-nums">
                  {c.correct} / {c.total}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="assessment-result__block">
        <h2 className="assessment-result__subtitle">문항별 정답과 해설</h2>
        <ol className="assessment-result__items">
          {result.items.map((item) => {
            const state = outcomeOf(item);
            return (
              <li key={item.itemId}>
                <details open={!item.correct} className="assessment-item">
                  <summary>
                    <span className="assessment-item__number">문제 {item.position + 1}</span>
                    <Badge
                      variant={state.variant}
                      icon={<state.Icon size={12} aria-hidden="true" />}
                    >
                      {state.label}
                    </Badge>
                    <span className="text-fg-secondary type-small">
                      {typeLabel(item.exercise.type)}
                    </span>
                  </summary>
                  <div className="assessment-item__body">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="ai">
                        {item.reviewSkipped ? 'AI 생성 · 검토 생략' : 'AI 생성'}
                      </Badge>
                      <ReportButton exerciseId={item.exercise.id} />
                    </div>
                    <Markdown text={item.exercise.prompt} />
                    {item.exercise.code !== null && <ExerciseCode view={item.exercise} />}
                    <h3 className="assessment-item__label">내 답</h3>
                    {item.answer.kind === 'none' ? (
                      <p className="m-0 text-fg-secondary">답하지 않았어요.</p>
                    ) : (
                      <SolutionContent solution={item.answer} />
                    )}
                    <h3 className="assessment-item__label">정답</h3>
                    {item.solution.kind === 'none' ? (
                      <p className="m-0 text-fg-secondary">정답을 표시할 수 없어요.</p>
                    ) : (
                      <SolutionContent solution={item.solution} />
                    )}
                    {item.feedback.length > 0 && (
                      <ul className="m-0 grid gap-1 pl-5 text-fg-secondary type-small">
                        {item.feedback.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    )}
                    <h3 className="assessment-item__label">해설</h3>
                    <Markdown text={item.explanation} />
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="assessment-result__actions">
        <Link to="/mock-exams" className="pi-button pi-button--primary pi-button--md no-underline">
          새 모의고사 만들기
        </Link>
      </div>
    </section>
  );
}
