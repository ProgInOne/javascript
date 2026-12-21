import {
  type MockExamAvailability,
  type MockExamSummary,
  type MockExamStatus,
} from '@proginone/shared';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  Select,
  Skeleton,
  type BadgeVariant,
} from '@proginone/ui';
import { ApiRequestError } from '@proginone/web-kit/api/client';
import { coursesQuery } from '@proginone/web-kit/api/queries';
import { cardClass, pageClass, pageTitleClass } from '@proginone/web-kit/shell/layout';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { AlertTriangle, FilePlus2, ListChecks } from 'lucide-react';
import { useState } from 'react';
import { createMockExam, mockExamAvailabilityQuery, mockExamListQuery } from './api.ts';
import { dateTimeText, minutesText, STATUS_LABELS, unavailableText } from './format.ts';

const COUNTS = Array.from({ length: 11 }, (_, i) => String(10 + i));
const MINUTES = ['10', '15', '20', '25', '30', '40', '45', '50', '60'];

const STATUS_BADGE: Readonly<Record<MockExamStatus, BadgeVariant>> = {
  generating: 'neutral',
  ready: 'brand',
  in_progress: 'warning',
  completed: 'success',
  failed: 'error',
  abandoned: 'neutral',
};

/** `/mock-exams`: list past mock exams and start an AI-generated one (D-104). */
export function MockExamsScreen() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const availability = useQuery(mockExamAvailabilityQuery);
  const list = useQuery(mockExamListQuery);
  const courses = useQuery(coursesQuery);
  const [courseId, setCourseId] = useState('');
  const [count, setCount] = useState('10');
  const [minutes, setMinutes] = useState('15');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warningOpen, setWarningOpen] = useState(false);

  const courseList = courses.data?.tracks.flatMap((track) => track.courses) ?? [];
  const firstCourse = courseList[0]?.id ?? '';
  const selectedCourse = courseId !== '' ? courseId : firstCourse;
  const avail = availability.data;
  // The button stays clickable when the AI gate is closed; pressing it shows the reason as a
  // warning instead (D-104).
  const canCreate = selectedCourse !== '' && !courses.isPending && !creating;
  const warningText = availability.isPending
    ? 'AI 연결과 사용량을 확인하는 중이에요. 잠시 후 다시 시도해 주세요.'
    : availability.isError
      ? 'AI 연결과 사용량을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.'
      : avail
        ? unavailableText(avail)
        : '지금은 모의고사를 만들 수 없어요.';

  const requestCreate = async () => {
    if (!canCreate) return;
    setCreating(true);
    setError(null);
    try {
      // Read the AI connection and usage fresh before deciding: a cached value can be stale.
      const latest = await availability.refetch();
      if (latest.isError || latest.data?.available !== true) {
        setWarningOpen(true);
        return;
      }
      const exam = await createMockExam({
        courseId: selectedCourse,
        count: Number(count),
        timeLimitSeconds: Number(minutes) * 60,
      });
      await queryClient.invalidateQueries({ queryKey: ['mock-exams'] });
      await navigate({ to: '/mock-exams/$examId', params: { examId: exam.id } });
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : '모의고사를 만들지 못했어요.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className={pageClass}>
      <h1 className={pageTitleClass}>모의고사</h1>
      <div className="grid gap-6">
        <section className={cardClass} aria-labelledby="mock-create-title">
          <h2 id="mock-create-title" className="m-0 type-h2 text-heading">
            AI 모의고사 만들기
          </h2>
          <p className="mt-2 mb-4 text-fg-secondary type-body">
            선택한 과정에서 AI가 문제를 만들어요. 제한 시간 안에 풀고 제출하면 점수와 문항별 해설을
            볼 수 있어요. 결과는 숙련도·복습 일정·단원 진도에 반영되지 않아요.
          </p>
          <AvailabilityNote
            availability={availability.isPending ? undefined : avail}
            error={availability.isError}
            onRetry={() => void availability.refetch()}
          />
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <Select
              label="과정"
              value={selectedCourse}
              onValueChange={setCourseId}
              options={courseList.map((course) => ({ value: course.id, label: course.title }))}
              disabled={courseList.length === 0}
            />
            <Select
              label="문항 수"
              value={count}
              onValueChange={setCount}
              options={COUNTS.map((n) => ({ value: n, label: `${n}문항` }))}
            />
            <Select
              label="제한 시간"
              value={minutes}
              onValueChange={setMinutes}
              options={MINUTES.map((m) => ({ value: m, label: `${m}분` }))}
            />
          </div>
          {error && (
            <p role="alert" className="practice-error mt-3">
              {error}
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              icon={<FilePlus2 size={16} aria-hidden="true" />}
              loading={creating}
              disabled={!canCreate}
              onClick={() => void requestCreate()}
            >
              모의고사 만들기
            </Button>
            {avail?.reason === 'exam_in_progress' && avail.activeMockExamId && (
              <Link
                to="/mock-exams/$examId"
                params={{ examId: avail.activeMockExamId }}
                className="pi-button pi-button--secondary pi-button--md no-underline"
              >
                진행 중인 모의고사 이어하기
              </Link>
            )}
          </div>
          <Dialog
            open={warningOpen}
            onOpenChange={setWarningOpen}
            title="지금은 모의고사를 만들 수 없어요"
            description={warningText}
            footer={
              <>
                {avail?.reason === 'ai_not_connected' && (
                  <Link
                    to="/settings/ai"
                    className="pi-button pi-button--primary pi-button--md no-underline"
                    onClick={() => {
                      setWarningOpen(false);
                    }}
                  >
                    AI 설정으로 가기
                  </Link>
                )}
                <Button
                  variant="secondary"
                  onClick={() => {
                    setWarningOpen(false);
                  }}
                >
                  확인
                </Button>
              </>
            }
          >
            {avail?.reason === 'exam_in_progress' && avail.activeMockExamId && (
              <p className="m-0 text-fg-secondary type-small">
                진행 중인 모의고사가 있어요.{' '}
                <Link
                  to="/mock-exams/$examId"
                  params={{ examId: avail.activeMockExamId }}
                  className="text-link"
                  onClick={() => {
                    setWarningOpen(false);
                  }}
                >
                  이어서 풀기
                </Link>
              </p>
            )}
          </Dialog>
        </section>

        <section aria-labelledby="mock-list-title">
          <h2 id="mock-list-title" className="m-0 mb-3 type-h2 text-heading">
            지난 모의고사
          </h2>
          {list.isPending ? (
            <Skeleton variant="card" height={160} />
          ) : list.isError ? (
            <ErrorState
              variant="panel"
              title="모의고사 목록을 불러오지 못했어요"
              description={
                list.error instanceof ApiRequestError
                  ? list.error.message
                  : '잠시 후 다시 시도해 주세요.'
              }
              action={<Button onClick={() => void list.refetch()}>다시 시도</Button>}
            />
          ) : list.data.exams.length === 0 ? (
            <EmptyState
              icon={ListChecks}
              title="아직 만든 모의고사가 없어요"
              description="AI 사용량이 충분할 때 위에서 첫 모의고사를 만들어 보세요."
            />
          ) : (
            <ul className="m-0 grid list-none gap-3 p-0">
              {list.data.exams.map((exam) => (
                <ExamSummaryRow key={exam.id} exam={exam} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function AvailabilityNote({
  availability,
  error,
  onRetry,
}: {
  availability: MockExamAvailability | undefined;
  error: boolean;
  onRetry: () => void;
}) {
  if (error) {
    return (
      <p role="alert" className="practice-error m-0">
        AI 사용량을 확인하지 못했어요.{' '}
        <Button variant="link" size="sm" onClick={onRetry}>
          다시 시도
        </Button>
      </p>
    );
  }
  if (!availability) {
    return <p className="m-0 text-fg-secondary type-small">AI 연결과 사용량을 확인하는 중…</p>;
  }
  const reason = unavailableText(availability);
  if (reason !== null) {
    return (
      <p
        className="m-0 flex items-start gap-2 rounded-lg border border-(--color-warning-border) bg-(--color-warning-bg) px-3 py-2 text-(--color-warning-fg) type-small"
        role="status"
      >
        <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span>{reason}</span>
      </p>
    );
  }
  return (
    <p className="m-0 rounded-lg bg-subtle px-3 py-2 text-fg-secondary type-small" role="status">
      AI 연결됨 · 사용량{' '}
      {availability.highestUsedPercent === null
        ? '확인 중'
        : `${String(availability.highestUsedPercent)}%`}{' '}
      (기준 {String(availability.maxStartUsedPercent)}% 이하일 때 만들 수 있어요)
    </p>
  );
}

function ExamSummaryRow({ exam }: { exam: MockExamSummary }) {
  return (
    <li className={`${cardClass} list-none`}>
      <div className="flex flex-wrap items-center gap-3">
        <Link
          to="/mock-exams/$examId"
          params={{ examId: exam.id }}
          className="type-h3 text-heading no-underline hover:underline"
        >
          {exam.title}
        </Link>
        <Badge variant={STATUS_BADGE[exam.status]}>{STATUS_LABELS[exam.status]}</Badge>
        <span className="ml-auto text-fg-tertiary type-small">{dateTimeText(exam.createdAt)}</span>
      </div>
      <p className="mt-1 mb-0 text-fg-secondary type-small">
        {exam.count}문항 · {minutesText(exam.timeLimitSeconds)}
        {exam.status === 'completed' && exam.score !== null && (
          <>
            {' · '}
            <strong className="text-heading">{Math.round(exam.score)}점</strong>
            {exam.correctCount !== null && ` (${String(exam.correctCount)}/${String(exam.count)})`}
          </>
        )}
        {exam.status === 'failed' && exam.errorCode !== null && ` · ${exam.errorCode}`}
      </p>
    </li>
  );
}
