import type { MockExam } from '@proginone/shared';
import { Badge, Button, ErrorState, Skeleton } from '@proginone/ui';
import { ApiRequestError } from '@proginone/web-kit/api/client';
import { pageClass } from '@proginone/web-kit/shell/layout';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, ArrowRight, Clock, Flag, Send } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useExerciseRunner } from '../practice/useExerciseRunner.ts';
import {
  abandonMockExam,
  finishMockExam,
  mockExamQuery,
  startMockExam,
  submitMockExamVerifications,
} from './api.ts';
import {
  clockText,
  generationErrorText,
  jobStatusText,
  minutesText,
  STATUS_LABELS,
} from './format.ts';
import { MockExamItem } from './MockExamItem.tsx';
import { MockExamResultView } from './MockExamResult.tsx';

const LIST_LINK = 'pi-button pi-button--ghost pi-button--md inline-flex items-center no-underline';

/** `/mock-exams/:examId`: generation, start, exam taking and the result of one mock exam. */
export function MockExamScreen({ examId }: { examId: string }) {
  const queryClient = useQueryClient();
  const query = useQuery({
    ...mockExamQuery(examId),
    // Generation runs as a background job: poll while it works.
    refetchInterval: (q) => (q.state.data?.status === 'generating' ? 1500 : false),
  });
  const setExam = useCallback(
    (next: MockExam) => {
      queryClient.setQueryData(mockExamQuery(examId).queryKey, next);
    },
    [queryClient, examId],
  );

  if (query.isPending) {
    return (
      <div className={pageClass}>
        <Skeleton variant="card" height={360} />
      </div>
    );
  }
  if (query.isError) {
    const e = query.error instanceof ApiRequestError ? query.error : null;
    return (
      <div className={pageClass}>
        <ErrorState
          variant="page"
          headingLevel={1}
          title={
            e?.code === 'NOT_FOUND' ? '모의고사를 찾을 수 없어요' : '모의고사를 불러오지 못했어요'
          }
          description={e?.message ?? '잠시 후 다시 시도해 주세요.'}
          code={e?.code ?? 'INTERNAL'}
          action={<Button onClick={() => void query.refetch()}>다시 시도</Button>}
        />
      </div>
    );
  }
  const exam = query.data;
  if (exam.status === 'generating') {
    return <GeneratingView exam={exam} onExam={setExam} />;
  }
  if (exam.status === 'failed') {
    return <FailedView exam={exam} />;
  }
  if (exam.status === 'abandoned') {
    return <AbandonedView exam={exam} />;
  }
  if (exam.status === 'ready') {
    return <ReadyView exam={exam} onExam={setExam} />;
  }
  if (exam.status === 'in_progress') {
    return <ExamTaking exam={exam} onExam={setExam} />;
  }
  if (exam.result) {
    return (
      <div className={pageClass}>
        <MockExamResultView exam={exam} result={exam.result} />
      </div>
    );
  }
  return (
    <div className={pageClass}>
      <ErrorState
        variant="page"
        headingLevel={1}
        title="결과를 불러오지 못했어요"
        description="잠시 후 모의고사 목록에서 다시 열어 주세요."
        code="INTERNAL"
        action={
          <Link
            to="/mock-exams"
            className="pi-button pi-button--primary pi-button--md no-underline"
          >
            모의고사 목록
          </Link>
        }
      />
    </div>
  );
}

/** While the job works: progress, the verification handshake, and give-up. */
function GeneratingView({ exam, onExam }: { exam: MockExam; onExam: (exam: MockExam) => void }) {
  const hidden = useExerciseRunner().hidden;
  const processedRef = useRef(new Set<string>());
  const verifyingRef = useRef(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [abandoning, setAbandoning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const verificationTasks = exam.job?.status === 'verifying' ? exam.job.verificationTasks : null;
  const tasks = useMemo(() => verificationTasks ?? [], [verificationTasks]);

  useEffect(() => {
    if (verifyingRef.current) return;
    const pending = tasks.filter((t) => !processedRef.current.has(t.candidateId));
    if (pending.length === 0) return;
    verifyingRef.current = true;
    void (async () => {
      try {
        const { verifyCandidate } = await import('./verify.ts');
        const results = await Promise.all(pending.map((t) => verifyCandidate(t, hidden)));
        const updated = await submitMockExamVerifications(exam.id, { results });
        for (const t of pending) processedRef.current.add(t.candidateId);
        setVerifyError(null);
        onExam(updated);
      } catch (e) {
        setVerifyError(
          e instanceof ApiRequestError
            ? e.message
            : '만든 문제를 실행으로 확인하지 못했어요. 잠시 후 다시 시도해 주세요.',
        );
      } finally {
        verifyingRef.current = false;
      }
    })();
  }, [tasks, exam.id, hidden, onExam]);

  const abandon = async () => {
    setAbandoning(true);
    setError(null);
    try {
      onExam(await abandonMockExam(exam.id));
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : '그만두지 못했어요.');
    } finally {
      setAbandoning(false);
    }
  };

  const job = exam.job;
  const accepted = job?.acceptedCount ?? 0;
  const message = verifyError ?? error;

  return (
    <div className={pageClass}>
      <section className="assessment-start" aria-labelledby="mock-generating-title">
        <p className="m-0 text-fg-tertiary type-small">{exam.title} · AI 생성 모의고사</p>
        <h1 id="mock-generating-title" className="assessment-start__title">
          AI가 모의고사를 만드는 중이에요
        </h1>
        <p className="m-0 text-fg-secondary type-body" role="status" aria-live="polite">
          <strong className="text-heading">
            {accepted} / {exam.count}문항
          </strong>{' '}
          완성{job ? ` · ${jobStatusText(job.status)}` : ''}
        </p>
        <p className="m-0 text-fg-secondary type-small">
          문제 {exam.count}문항 · 제한 시간 {minutesText(exam.timeLimitSeconds)}. 문제를 만든 뒤
          실행 샌드박스로 정답과 함정을 확인해요. 이 화면을 닫으면 확인이 필요한 문제를 마무리하지
          못할 수 있어요.
        </p>
        {message && (
          <p role="alert" className="practice-error">
            {message}
          </p>
        )}
        <div className="assessment-result__actions">
          <Button
            variant="secondary"
            icon={<Flag size={16} aria-hidden="true" />}
            loading={abandoning}
            onClick={() => void abandon()}
          >
            그만두기
          </Button>
          <Link to="/mock-exams" className={LIST_LINK}>
            모의고사 목록
          </Link>
        </div>
      </section>
    </div>
  );
}

function FailedView({ exam }: { exam: MockExam }) {
  const code = exam.errorCode ?? exam.job?.errorCode ?? null;
  return (
    <div className={pageClass}>
      <section className="assessment-start" aria-labelledby="mock-failed-title">
        <p className="m-0 text-fg-tertiary type-small">{exam.title} · AI 생성 모의고사</p>
        <h1 id="mock-failed-title" className="assessment-start__title">
          모의고사를 만들지 못했어요
        </h1>
        <p className="m-0 text-fg-secondary type-body">{generationErrorText(code)}</p>
        {code && <p className="m-0 type-caption text-fg-tertiary">오류 코드: {code}</p>}
        <div className="assessment-result__actions">
          <Link
            to="/mock-exams"
            className="pi-button pi-button--primary pi-button--md no-underline"
          >
            모의고사 목록
          </Link>
        </div>
      </section>
    </div>
  );
}

function AbandonedView({ exam }: { exam: MockExam }) {
  return (
    <div className={pageClass}>
      <section className="assessment-start" aria-labelledby="mock-abandoned-title">
        <p className="m-0 text-fg-tertiary type-small">{exam.title} · AI 생성 모의고사</p>
        <h1 id="mock-abandoned-title" className="assessment-start__title">
          모의고사를 그만두었어요
        </h1>
        <p className="m-0 text-fg-secondary type-body">
          기록은 남지 않아요. 필요하면 새 모의고사를 만들어 보세요.
        </p>
        <div className="assessment-result__actions">
          <Link
            to="/mock-exams"
            className="pi-button pi-button--primary pi-button--md no-underline"
          >
            모의고사 목록
          </Link>
        </div>
      </section>
    </div>
  );
}

/** A ready exam: the rules, then start (sets the deadline on the server). */
function ReadyView({ exam, onExam }: { exam: MockExam; onExam: (exam: MockExam) => void }) {
  const [starting, setStarting] = useState(false);
  const [abandoning, setAbandoning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    setStarting(true);
    setError(null);
    try {
      onExam(await startMockExam(exam.id));
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : '시험을 시작하지 못했어요.');
    } finally {
      setStarting(false);
    }
  };
  const abandon = async () => {
    setAbandoning(true);
    setError(null);
    try {
      onExam(await abandonMockExam(exam.id));
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : '그만두지 못했어요.');
    } finally {
      setAbandoning(false);
    }
  };

  return (
    <div className={pageClass}>
      <section className="assessment-start" aria-labelledby="mock-ready-title">
        <p className="m-0 text-fg-tertiary type-small">{exam.title} · AI 생성 모의고사</p>
        <h1 id="mock-ready-title" className="assessment-start__title">
          모의고사 준비
        </h1>
        <dl className="assessment-start__facts">
          <div>
            <dt>문항</dt>
            <dd>{exam.count}문항</dd>
          </div>
          <div>
            <dt>제한 시간</dt>
            <dd>{minutesText(exam.timeLimitSeconds)}</dd>
          </div>
          <div>
            <dt>결과 반영</dt>
            <dd>숙련도에 반영 안 함</dd>
          </div>
        </dl>
        <ul className="m-0 grid gap-1 pl-5 text-fg-secondary type-small">
          <li>시험 중에는 힌트·AI 튜터·정답 보기를 쓸 수 없어요.</li>
          <li>문제는 여러 번 제출할 수 있고, 마지막에 제출한 답으로 채점돼요.</li>
          <li>제한 시간이 끝나면 자동으로 제출되고, 답하지 않은 문제는 오답이에요.</li>
          <li>정오와 해설은 최종 제출 뒤에만 볼 수 있어요.</li>
          <li>
            AI가 만든 문제라 틀린 문제는 결과 화면에서 신고할 수 있어요. 결과는 숙련도·복습
            일정·단원 진도에 반영되지 않아요.
          </li>
        </ul>
        {error && (
          <p role="alert" className="practice-error">
            {error}
          </p>
        )}
        <div className="assessment-result__actions">
          <Button variant="primary" loading={starting} onClick={() => void start()}>
            시험 시작
          </Button>
          <Button
            variant="secondary"
            icon={<Flag size={16} aria-hidden="true" />}
            loading={abandoning}
            onClick={() => void abandon()}
          >
            그만두기
          </Button>
          <Link to="/mock-exams" className={LIST_LINK}>
            모의고사 목록
          </Link>
        </div>
      </section>
    </div>
  );
}

/** An exam in progress: timer, question navigation, per-item submit and the final submit. */
function ExamTaking({ exam, onExam }: { exam: MockExam; onExam: (exam: MockExam) => void }) {
  const items = exam.items;
  const [index, setIndex] = useState(() => {
    const next = items.findIndex((item) => item.status !== 'answered');
    return next >= 0 ? next : 0;
  });
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [confirming, setConfirming] = useState(false);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [abandoning, setAbandoning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const finishingRef = useRef(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, []);

  const remaining = exam.deadlineAt === null ? 0 : Math.max(0, exam.deadlineAt - now);
  const expired = exam.deadlineAt !== null && remaining <= 0;

  const finish = useCallback(async () => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    setFinishing(true);
    setError(null);
    try {
      const updated = await finishMockExam(exam.id);
      onExam(updated);
    } catch (e) {
      finishingRef.current = false;
      setError(
        e instanceof ApiRequestError
          ? e.message
          : '최종 제출하지 못했어요. 잠시 후 다시 시도해 주세요.',
      );
    } finally {
      setFinishing(false);
    }
  }, [exam.id, onExam]);

  useEffect(() => {
    if (!expired) return;
    const timer = setTimeout(() => {
      void finish();
    }, 0);
    return () => {
      clearTimeout(timer);
    };
  }, [expired, finish]);

  const abandon = async () => {
    setAbandoning(true);
    setError(null);
    try {
      onExam(await abandonMockExam(exam.id));
    } catch (e) {
      setError(e instanceof ApiRequestError ? e.message : '그만두지 못했어요.');
    } finally {
      setAbandoning(false);
    }
  };

  const markAnswered = (itemId: string) => {
    onExam({
      ...exam,
      items: exam.items.map((item) =>
        item.id === itemId ? { ...item, status: 'answered' } : item,
      ),
    });
  };

  const answered = items.filter((item) => item.status === 'answered').length;
  const unanswered = items.length - answered;
  const current = items[Math.min(index, Math.max(0, items.length - 1))];
  const urgent = remaining <= 60_000;

  return (
    <div className={pageClass}>
      <div className="practice-session">
        <div className="practice-session__bar">
          <div>
            <p className="m-0 text-fg-tertiary type-small">
              {exam.title} · AI 생성 모의고사 · {STATUS_LABELS[exam.status]}
            </p>
            <h1 className="practice-session__heading m-0">
              문제 {index + 1} / {items.length}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Badge
              variant={urgent ? 'error' : 'neutral'}
              icon={<Clock size={12} aria-hidden="true" />}
            >
              남은 시간{' '}
              <span role="timer" aria-label="남은 시간" className="tabular-nums">
                {clockText(remaining)}
              </span>
            </Badge>
            <span className="text-fg-secondary type-small">
              제출 {answered} / {items.length}
            </span>
          </div>
        </div>

        <nav aria-label="모의고사 문항" className="flex flex-wrap gap-1">
          {items.map((item, i) => (
            <button
              key={item.id}
              type="button"
              aria-label={`문제 ${i + 1}${item.status === 'answered' ? ', 제출함' : ', 미제출'}`}
              aria-current={i === index ? 'step' : undefined}
              data-answered={item.status === 'answered' ? '' : undefined}
              className="text-sm inline-flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface text-fg-secondary tabular-nums hover:bg-hover aria-[current=step]:border-action aria-[current=step]:bg-action aria-[current=step]:font-bold aria-[current=step]:text-on-action data-[answered]:bg-selected"
              onClick={() => {
                setIndex(i);
              }}
            >
              {i + 1}
            </button>
          ))}
        </nav>

        {current ? (
          <MockExamItem
            key={current.id}
            examId={exam.id}
            item={current}
            index={index}
            total={items.length}
            answer={current.id in answers ? answers[current.id] : undefined}
            onChange={(next) => {
              setAnswers((prev) => ({ ...prev, [current.id]: next }));
            }}
            onSubmitted={markAnswered}
          />
        ) : (
          <p className="m-0 text-fg-secondary">표시할 문제가 없어요.</p>
        )}

        {error && (
          <p role="alert" className="practice-error">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            icon={<ArrowLeft size={16} aria-hidden="true" />}
            disabled={index === 0}
            onClick={() => {
              setIndex((i) => Math.max(0, i - 1));
            }}
          >
            이전 문제
          </Button>
          <Button
            variant="secondary"
            icon={<ArrowRight size={16} aria-hidden="true" />}
            disabled={index >= items.length - 1}
            onClick={() => {
              setIndex((i) => Math.min(items.length - 1, i + 1));
            }}
          >
            다음 문제
          </Button>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {confirmAbandon ? (
              <>
                <span className="text-fg-secondary type-small">
                  시험을 포기할까요? 기록이 남지 않아요.
                </span>
                <Button variant="danger" loading={abandoning} onClick={() => void abandon()}>
                  포기하기
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setConfirmAbandon(false);
                  }}
                >
                  취소
                </Button>
              </>
            ) : (
              <Button
                variant="ghost"
                onClick={() => {
                  setConfirmAbandon(true);
                }}
              >
                시험 포기
              </Button>
            )}
            {confirming ? (
              <>
                <span className="text-fg-secondary type-small">
                  {unanswered > 0 ? `답하지 않은 ${unanswered}문항은 오답 처리돼요. ` : ''}
                  최종 제출할까요?
                </span>
                <Button variant="primary" loading={finishing} onClick={() => void finish()}>
                  최종 제출
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setConfirming(false);
                  }}
                >
                  취소
                </Button>
              </>
            ) : (
              <Button
                variant="primary"
                icon={<Send size={16} aria-hidden="true" />}
                loading={finishing}
                disabled={expired}
                onClick={() => {
                  setConfirming(true);
                }}
              >
                최종 제출
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
