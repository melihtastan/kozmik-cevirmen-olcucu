import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { SplitExamWorkspace } from '@/components/exam';
import { AppShell, Button, ProgressBar } from '@/components/ui';
import type { ExamStage } from '@/components/ui';
import { useExamSession } from '@/hooks/useExamSession';
import { useQuestionTimer } from '@/hooks/useQuestionTimer';
import type { AnswerDoc, QuestionDoc, SaveStatus } from '@/types/schema';

const STAGE_ROUTES: Record<ExamStage, string> = {
  1: '/exam/profile',
  2: '/exam/archetype',
  3: '/exam/translation',
  4: '/exam/continuity',
};

function hasAnswerContent(answer: AnswerDoc | undefined): boolean {
  if (!answer) {
    return false;
  }
  if (answer.auto_format_report && answer.auto_format_report.plain_char_count > 0) {
    return true;
  }
  if (!answer.rich_text_html) {
    return false;
  }
  const stripped = answer.rich_text_html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .trim();
  return stripped.length > 0;
}

function getTierLabel(question: QuestionDoc, index: number): string {
  const tierNum = question.tier ?? index + 1;
  return `3.${index + 1} · Tier ${tierNum}`;
}

export function TranslationStagePage() {
  const navigate = useNavigate();
  const {
    questions,
    questionsLoading,
    draft,
    saveStatus,
    setCurrentStage,
    upsertAnswer,
    addStageDuration,
  } = useExamSession();

  const mappedSaveStatus: SaveStatus =
    saveStatus === 'local-only' ? 'offline' : saveStatus;

  const draftActive = Boolean(draft && draft.status === 'draft' && draft.invite_code);

  const stageQuestions = useMemo(
    () =>
      questions
        .filter((q) => q.stage === 3 && q.active)
        .sort((a, b) => (a.tier ?? a.order) - (b.tier ?? b.order)),
    [questions],
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const safeIndex = Math.min(activeIndex, Math.max(0, stageQuestions.length - 1));
  const activeQuestion = stageQuestions[safeIndex] ?? null;
  const activeAnswer = activeQuestion ? draft?.answers[activeQuestion.id] : undefined;

  const latestPayloadRef = useRef<{
    html: string;
    json?: Record<string, unknown>;
  }>({
    html: activeAnswer?.rich_text_html ?? '',
    json: activeAnswer?.rich_text_json,
  });
  const pasteEventsRef = useRef<number>(activeAnswer?.paste_events_count ?? 0);
  const pastedCharsRef = useRef<number>(activeAnswer?.pasted_char_count ?? 0);
  const activeQuestionRef = useRef<QuestionDoc | null>(activeQuestion);
  const stageEnteredAtRef = useRef<number>(Date.now());
  const isDirtyRef = useRef<boolean>(false);

  useEffect(() => {
    activeQuestionRef.current = activeQuestion;
    latestPayloadRef.current = {
      html: activeAnswer?.rich_text_html ?? '',
      json: activeAnswer?.rich_text_json,
    };
    pasteEventsRef.current = activeAnswer?.paste_events_count ?? 0;
    pastedCharsRef.current = activeAnswer?.pasted_char_count ?? 0;
    isDirtyRef.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeQuestion?.id]);

  const { getSnapshot } = useQuestionTimer({
    questionId: activeQuestion?.id ?? 'stage3-none',
    initialDurationSec: activeAnswer?.duration_sec ?? 0,
    initialBlurCount: activeAnswer?.tab_blur_count ?? 0,
    enabled: Boolean(draftActive && activeQuestion),
  });

  const getSnapshotRef = useRef(getSnapshot);
  getSnapshotRef.current = getSnapshot;

  const flushActiveQuestion = useCallback(
    (force = false) => {
      const question = activeQuestionRef.current;
      if (!question || !draft) {
        return;
      }

      const timer = getSnapshotRef.current();
      const existing = draft.answers[question.id];
      const hasAnyTelemetryChange =
        timer.duration_sec !== (existing?.duration_sec ?? 0) ||
        timer.tab_blur_count !== (existing?.tab_blur_count ?? 0);

      if (!force && !isDirtyRef.current && !hasAnyTelemetryChange && !existing) {
        return;
      }

      const nextAnswer: AnswerDoc = {
        question_id: question.id,
        stage: 3,
        type: question.type,
        rich_text_html: latestPayloadRef.current.html,
        rich_text_json: latestPayloadRef.current.json,
        auto_format_report: existing?.auto_format_report,
        duration_sec: Math.max(timer.duration_sec, existing?.duration_sec ?? 0),
        paste_events_count: pasteEventsRef.current,
        pasted_char_count: pastedCharsRef.current,
        pasted_char_ratio: existing?.pasted_char_ratio ?? 0,
        tab_blur_count: Math.max(timer.tab_blur_count, existing?.tab_blur_count ?? 0),
        updated_at: new Date().toISOString(),
      };

      isDirtyRef.current = false;
      upsertAnswer(nextAnswer);
    },
    [draft, upsertAnswer],
  );

  const flushStageDuration = useCallback(() => {
    const now = Date.now();
    const elapsedSec = Math.floor((now - stageEnteredAtRef.current) / 1000);
    if (elapsedSec > 0) {
      stageEnteredAtRef.current = now;
      addStageDuration(3, elapsedSec);
    }
  }, [addStageDuration]);

  const flushActiveQuestionRef = useRef(flushActiveQuestion);
  flushActiveQuestionRef.current = flushActiveQuestion;
  const flushStageDurationRef = useRef(flushStageDuration);
  flushStageDurationRef.current = flushStageDuration;

  useEffect(() => {
    stageEnteredAtRef.current = Date.now();
    return () => {
      if (draftActive) {
        flushActiveQuestionRef.current(false);
        flushStageDurationRef.current();
      }
    };
  }, [draftActive]);

  const handleEditorChange = useCallback(
    (payload: { html: string; json: Record<string, unknown>; plainText: string }) => {
      const question = activeQuestionRef.current;
      if (!question || !draft) {
        return;
      }

      latestPayloadRef.current = { html: payload.html, json: payload.json };
      isDirtyRef.current = true;
      const timer = getSnapshotRef.current();
      const existing = draft.answers[question.id];

      upsertAnswer({
        question_id: question.id,
        stage: 3,
        type: question.type,
        rich_text_html: payload.html,
        rich_text_json: payload.json,
        duration_sec: Math.max(timer.duration_sec, existing?.duration_sec ?? 0),
        paste_events_count: pasteEventsRef.current,
        pasted_char_count: pastedCharsRef.current,
        pasted_char_ratio: existing?.pasted_char_ratio ?? 0,
        tab_blur_count: Math.max(timer.tab_blur_count, existing?.tab_blur_count ?? 0),
        updated_at: new Date().toISOString(),
      });
    },
    [draft, upsertAnswer],
  );

  const handlePasteTelemetry = useCallback(
    (pastedCharCount: number) => {
      const question = activeQuestionRef.current;
      if (!question || !draft) {
        return;
      }

      pasteEventsRef.current += 1;
      pastedCharsRef.current += Math.max(0, Math.round(pastedCharCount));
      isDirtyRef.current = true;

      const timer = getSnapshotRef.current();
      const existing = draft.answers[question.id];

      upsertAnswer({
        question_id: question.id,
        stage: 3,
        type: question.type,
        rich_text_html: latestPayloadRef.current.html,
        rich_text_json: latestPayloadRef.current.json,
        duration_sec: Math.max(timer.duration_sec, existing?.duration_sec ?? 0),
        paste_events_count: pasteEventsRef.current,
        pasted_char_count: pastedCharsRef.current,
        pasted_char_ratio: existing?.pasted_char_ratio ?? 0,
        tab_blur_count: Math.max(timer.tab_blur_count, existing?.tab_blur_count ?? 0),
        updated_at: new Date().toISOString(),
      });
    },
    [draft, upsertAnswer],
  );

  const handleSelectQuestion = useCallback(
    (nextIdx: number) => {
      if (nextIdx === safeIndex || nextIdx < 0 || nextIdx >= stageQuestions.length) {
        return;
      }
      flushActiveQuestion(false);
      setActiveIndex(nextIdx);
    },
    [flushActiveQuestion, safeIndex, stageQuestions.length],
  );

  const handleStageSelect = useCallback(
    (targetStage: ExamStage) => {
      if (targetStage === 3) {
        return;
      }
      flushActiveQuestion(false);
      flushStageDuration();
      navigate(STAGE_ROUTES[targetStage]);
    },
    [flushActiveQuestion, flushStageDuration, navigate],
  );

  const handleGoToStage4 = useCallback(() => {
    flushActiveQuestion(false);
    flushStageDuration();
    setCurrentStage(4);
    navigate('/exam/continuity');
  }, [flushActiveQuestion, flushStageDuration, navigate, setCurrentStage]);

  const completedCount = useMemo(
    () => stageQuestions.filter((q) => hasAnswerContent(draft?.answers[q.id])).length,
    [draft?.answers, stageQuestions],
  );

  const unansweredCount = stageQuestions.length - completedCount;
  const isLastQuestion = safeIndex === stageQuestions.length - 1;

  if (!draftActive || !draft) {
    return <Navigate to="/" replace />;
  }

  return (
    <AppShell
      currentStage={3}
      maxReachedStage={draft.current_stage}
      onStageSelect={handleStageSelect}
      saveStatus={mappedSaveStatus}
      onBrandClick={() => {
        flushActiveQuestion(false);
        flushStageDuration();
        navigate('/');
      }}
      fullWidth
      mainClassName="flex flex-col min-h-[calc(100vh-4rem)]"
    >
      {/* Üst Kademe Seçici ve İlerleme Şeridi */}
      <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 sm:px-6 py-3">
        <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="Çeviri kademeleri"
            className="flex flex-wrap items-center gap-1.5"
          >
            {stageQuestions.map((question, idx) => {
              const isActive = idx === safeIndex;
              const isDone = hasAnswerContent(draft.answers[question.id]);

              return (
                <button
                  key={question.id}
                  type="button"
                  onClick={() => handleSelectQuestion(idx)}
                  aria-current={isActive ? 'step' : undefined}
                  className={[
                    'inline-flex items-center gap-1.5 rounded-[4px] border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                    isActive
                      ? 'bg-[var(--bg-elevated)] border-[var(--brand-tag)] text-[var(--ink-heading)]'
                      : isDone
                        ? 'bg-transparent border-[var(--semantic-success)]/40 text-[var(--semantic-success)] hover:border-[var(--semantic-success)]/70'
                        : 'bg-transparent border-[var(--border-subtle)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-heading)]',
                  ].join(' ')}
                >
                  {isDone && (
                    <Check
                      className="h-3.5 w-3.5 shrink-0 text-[var(--semantic-success)]"
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                  )}
                  <span className="tabular-nums">{getTierLabel(question, idx)}</span>
                </button>
              );
            })}
          </nav>

          {stageQuestions.length > 0 && (
            <div className="w-full sm:w-52 shrink-0">
              <ProgressBar
                value={completedCount}
                max={stageQuestions.length}
                label="Bölüm İlerlemesi"
                valueText={`${completedCount} / ${stageQuestions.length}`}
                showValue
                size="sm"
                tone={
                  completedCount === stageQuestions.length ? 'success' : 'brand'
                }
              />
            </div>
          )}
        </div>
      </div>

      {/* İçerik Alanı */}
      {questionsLoading ? (
        <div className="flex-1 p-4 sm:p-6">
          <div className="mx-auto max-w-[1600px] space-y-4">
            <div className="h-12 rounded-[4px] bg-[var(--bg-surface)] animate-pulse" />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="h-[460px] rounded-[4px] bg-[var(--bg-well)] animate-pulse" />
              <div className="h-[460px] rounded-[4px] bg-[var(--bg-surface)] animate-pulse" />
            </div>
          </div>
        </div>
      ) : !activeQuestion ? (
        <div className="flex-1 px-4 sm:px-6 py-12">
          <div className="mx-auto max-w-xl flex flex-col gap-6">
            <div className="border-l-2 border-[var(--brand-tag)] pl-5 py-1">
              <p className="nav-label-upper text-[var(--ink-muted)] mb-1">
                Bölüm 3 / 4 · Aktif Soru Yok
              </p>
              <h1 className="font-serif text-2xl font-bold text-[var(--ink-heading)]">
                Bu bölüm için yayınlanmış soru bulunmuyor
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[var(--ink-body)]">
                Değerlendirme ekibi bu aşamayı boş bırakmış olabilir. Akışınız
                kilitlenmeden bir sonraki bölüme geçebilirsiniz.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="ghost"
                size="md"
                leftIcon={<ArrowLeft className="h-4 w-4" />}
                onClick={() => handleStageSelect(2)}
              >
                Bölüm 2&apos;ye Dön
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={handleGoToStage4}
                rightIcon={<ArrowRight className="h-4 w-4" />}
                className="rounded-[4px]"
              >
                Bölüm 4&apos;e Geç
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col">
          {/* Nötr Soru Başlığı — Bir Kez Söyle Kuralı: Sıfır ipucu */}
          <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 sm:px-6 py-4">
            <div className="mx-auto w-full max-w-[1600px]">
              <p className="nav-label-upper text-[var(--ink-muted)] mb-1">
                Bölüm 3 / 4 · {getTierLabel(activeQuestion, safeIndex)}
              </p>
              <h1 className="font-serif text-xl sm:text-2xl font-bold text-[var(--ink-heading)]">
                {activeQuestion.title}
              </h1>
              {activeQuestion.prompt_note && (
                <p className="mt-1 text-sm text-[var(--ink-body)]">
                  {activeQuestion.prompt_note}
                </p>
              )}
            </div>
          </div>

          {/* Bölünmüş Çalışma Alanı */}
          <div className="flex-1 px-4 sm:px-6 py-4 sm:py-5">
            <div className="mx-auto w-full max-w-[1600px]">
              <SplitExamWorkspace
                imageUrls={activeQuestion.image_urls}
                panelTitle={activeQuestion.title}
                editorKey={activeQuestion.id}
                valueHtml={activeAnswer?.rich_text_html ?? ''}
                onChange={handleEditorChange}
                onPasteTelemetry={handlePasteTelemetry}
                placeholder="Çeviri scriptinizi buraya yazın..."
              />
            </div>
          </div>

          {/* Alt Gezinme Çubuğu */}
          <footer className="sticky bottom-0 z-20 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 sm:px-6 py-3.5">
            <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                {safeIndex === 0 ? (
                  <Button
                    variant="secondary"
                    size="md"
                    leftIcon={<ArrowLeft className="h-4 w-4" />}
                    onClick={() => handleStageSelect(2)}
                  >
                    Bölüm 2&apos;ye Dön
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    size="md"
                    leftIcon={<ArrowLeft className="h-4 w-4" />}
                    onClick={() => handleSelectQuestion(safeIndex - 1)}
                  >
                    Önceki Kademe
                  </Button>
                )}
              </div>

              {isLastQuestion && unansweredCount > 0 && (
                <div
                  role="status"
                  className="inline-flex items-center gap-2 border-l-2 border-[var(--semantic-warning)] pl-3 py-0.5 text-xs text-[var(--semantic-warning)]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold tabular-nums">
                      {unansweredCount} kademe
                    </strong>{' '}
                    henüz boş; dilerseniz geri dönüp tamamlayabilir veya devam edebilirsiniz.
                  </span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                {!isLastQuestion ? (
                  <Button
                    variant="primary"
                    size="md"
                    rightIcon={<ArrowRight className="h-4 w-4" />}
                    onClick={() => handleSelectQuestion(safeIndex + 1)}
                    className="rounded-[4px]"
                  >
                    Sonraki Kademe
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="md"
                    rightIcon={<ArrowRight className="h-4 w-4" />}
                    onClick={handleGoToStage4}
                    className="rounded-[4px]"
                  >
                    Bölüm 4: Zanaat &amp; Devamlılık Bölümüne Geç
                  </Button>
                )}
              </div>
            </div>
          </footer>
        </div>
      )}
    </AppShell>
  );
}
