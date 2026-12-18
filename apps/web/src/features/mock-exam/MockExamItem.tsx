import { useExerciseShortcuts } from '@proginone/exercise-kit-ui';
import type { MockExamItemView } from '@proginone/shared';
import { Badge, Button, ErrorState } from '@proginone/ui';
import { ApiRequestError } from '@proginone/web-kit/api/client';
import { useTypeLabel, useWebLanguage, type KitExercise } from '@proginone/web-kit/language';
import { Markdown } from '@proginone/web-kit/practice/Markdown';
import { ExerciseCode } from '@proginone/web-kit/practice/parts';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useJsItemRuntime } from '../practice/useItemRuntime.ts';
import { submitMockExamItem } from './api.ts';

export interface MockExamItemProps {
  examId: string;
  item: MockExamItemView;
  index: number;
  total: number;
  answer: unknown;
  onChange: (answer: unknown) => void;
  onSubmitted: (itemId: string) => void;
}

/**
 * One question of a mock exam being taken (D-104): the shared exercise renderers with the
 * browser runtime, but no hints, tutor, solution or correctness until the exam ends. A question
 * may be submitted again while the exam runs; the last attempt counts.
 */
export function MockExamItem(props: MockExamItemProps) {
  const { exercises } = useWebLanguage().kit;
  const exercise = useMemo(
    () => exercises.parsePublicSpec(props.item.exercise.type, props.item.exercise.publicSpec),
    [exercises, props.item.exercise.type, props.item.exercise.publicSpec],
  );
  if (!exercise) {
    return (
      <ErrorState
        variant="panel"
        title="이 문제를 표시할 수 없어요"
        description="이 버전에서 지원하지 않는 문제 형식이에요."
        code="EXERCISE_UNSUPPORTED"
      />
    );
  }
  return <RunnableItem {...props} exercise={exercise} />;
}

function RunnableItem({
  examId,
  item,
  index,
  total,
  answer,
  onChange,
  onSubmitted,
  exercise,
}: MockExamItemProps & { exercise: KitExercise }) {
  const { exercises } = useWebLanguage().kit;
  const typeLabel = useTypeLabel();
  const promptId = useId();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startedAt = useRef<number | null>(null);
  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  const current = answer === undefined ? exercises.initialAnswer(exercise) : answer;
  const runtime = useJsItemRuntime({
    view: item.exercise,
    exercise,
    answer: current,
    graded: false,
    submitting,
    onError: (e) => {
      setError(e instanceof ApiRequestError ? e.message : '실행 환경을 준비하지 못했어요.');
    },
    clearError: () => {
      setError(null);
    },
  });
  const ready = exercises.isAnswerReady(exercise, current);
  const answered = item.status === 'answered';

  const submit = async () => {
    if (!ready || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const { runResult } = await runtime.beforeSubmit(current);
      await submitMockExamItem(examId, item.id, {
        answer: current,
        ...(runResult === undefined ? {} : { runResult }),
        startedAt: startedAt.current ?? Date.now(),
        activeMs: Math.max(0, Math.min(86_400_000, Date.now() - (startedAt.current ?? Date.now()))),
      });
      onSubmitted(item.id);
    } catch (e) {
      setError(
        e instanceof ApiRequestError ? e.message : '제출하지 못했어요. 잠시 후 다시 시도해 주세요.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  useExerciseShortcuts({
    onSubmit: () => void submit(),
    ...(runtime.onRunShortcut ? { onRun: runtime.onRunShortcut } : {}),
  });

  return (
    <article className="practice-problem" aria-labelledby={promptId}>
      <header className="practice-problem__meta">
        <h2 className="practice-problem__title" id={promptId}>
          문제 {index + 1}
          <span className="sr-only"> / {total}</span>
        </h2>
        <span className="text-fg-secondary type-small">{typeLabel(item.exercise.type)}</span>
        <Badge variant="ai">{item.reviewSkipped ? 'AI 생성 · 검토 생략' : 'AI 생성'}</Badge>
        <span
          className="text-fg-tertiary type-small"
          title={`난이도 L${String(item.exercise.difficulty)}`}
        >
          L{item.exercise.difficulty}
        </span>
        {answered && <Badge variant="neutral">제출함</Badge>}
      </header>
      <div className="practice-problem__prompt">
        <Markdown text={item.exercise.prompt} />
      </div>
      {!exercises.codeInSpec.has(item.exercise.type) && <ExerciseCode view={item.exercise} />}
      <exercises.Renderer
        exercise={exercise}
        value={current}
        onChange={onChange}
        disabled={submitting}
        labelledBy={promptId}
        {...runtime.rendererProps}
      />
      {runtime.note !== null && <p className="m-0 text-fg-secondary type-small">{runtime.note}</p>}
      {error && (
        <p role="alert" className="practice-error">
          {error}
        </p>
      )}
      {answered && (
        <p className="assessment-submitted m-0" role="status">
          제출했어요. 정오와 해설은 최종 제출 후에 볼 수 있어요. 답을 고치면 다시 제출할 수 있어요.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant={answered ? 'secondary' : 'primary'}
          loading={submitting}
          disabled={!ready}
          onClick={() => void submit()}
        >
          {answered ? '다시 제출' : '제출'}
        </Button>
        {!ready && (
          <span className="text-fg-secondary type-small">{exercises.notReadyReason(exercise)}</span>
        )}
      </div>
    </article>
  );
}
