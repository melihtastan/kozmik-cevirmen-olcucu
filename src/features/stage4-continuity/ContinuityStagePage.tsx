import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Send,
  X,
} from 'lucide-react';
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
  if (answer.selected_option) {
    return true;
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

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildDraftPayload(sourceText: string): {
  html: string;
  json: Record<string, unknown>;
  plainText: string;
} {
  const normalized = sourceText.trim();
  const lines = normalized.split(/\r?\n/).filter((line) => line.trim().length > 0);
  const html = lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('');
  const json: Record<string, unknown> = {
    type: 'doc',
    content: lines.map((line) => ({
      type: 'paragraph',
      content: [{ type: 'text', text: line }],
    })),
  };
  return { html, json, plainText: normalized };
}

function getTaskLabel(question: QuestionDoc, index: number): string {
  if (question.type === 'redaction') {
    return `Görev ${index + 1} · Redaksiyon`;
  }
  if (question.image_urls.length > 1) {
    return `Görev ${index + 1} · Ardışık Sayfa`;
  }
  return `Görev ${index + 1}`;
}

export function ContinuityStagePage() {
  const navigate = useNavigate();
  const {
    questions,
    questionsLoading,
    draft,
    saveStatus,
    upsertAnswer,
    addStageDuration,
    completeAndSubmitExam,
  } = useExamSession();

  const mappedSaveStatus: SaveStatus =
    saveStatus === 'local-only' ? 'offline' : saveStatus;

  const draftActive = Boolean(draft && draft.status === 'draft' && draft.invite_code);

  const stageQuestions = useMemo(
    () =>
      questions
        .filter((q) => q.stage === 4 && q.active)
        .sort((a, b) => a.order - b.order),
    [questions],
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [editorRevision, setEditorRevision] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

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
  const submittedRef = useRef<boolean>(false);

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
    questionId: activeQuestion?.id ?? 'stage4-none',
    initialDurationSec: activeAnswer?.duration_sec ?? 0,
    initialBlurCount: activeAnswer?.tab_blur_count ?? 0,
    enabled: Boolean(draftActive && activeQuestion && !isSubmitting),
  });

  const getSnapshotRef = useRef(getSnapshot);
  getSnapshotRef.current = getSnapshot;

  const flushActiveQuestion = useCallback(
    (force = false) => {
      if (submittedRef.current) {
        return;
      }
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

      isDirtyRef.current = false;
      upsertAnswer({
        question_id: question.id,
        stage: 4,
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
      });
    },
    [draft, upsertAnswer],
  );

  const flushStageDuration = useCallback(() => {
    if (submittedRef.current) {
      return;
    }
    const now = Date.now();
    const elapsedSec = Math.floor((now - stageEnteredAtRef.current) / 1000);
    if (elapsedSec > 0) {
      stageEnteredAtRef.current = now;
      addStageDuration(4, elapsedSec);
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
        stage: 4,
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

  // Taslak metni editöre aktarma — ASLA paste telemetrisi tetiklemez!
  const handleTransferDraftToEditor = useCallback(() => {
    if (!activeQuestion?.source_text_to_redact) {
      return;
    }
    const payload = buildDraftPayload(activeQuestion.source_text_to_redact);
    handleEditorChange(payload);
    setEditorRevision((prev) => prev + 1);
  }, [activeQuestion, handleEditorChange]);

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
        stage: 4,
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
      if (targetStage === 4) {
        return;
      }
      flushActiveQuestion(false);
      flushStageDuration();
      navigate(STAGE_ROUTES[targetStage]);
    },
    [flushActiveQuestion, flushStageDuration, navigate],
  );

  const handleOpenConfirm = useCallback(() => {
    flushActiveQuestion(false);
    setSubmitError(null);
    setConfirmOpen(true);
  }, [flushActiveQuestion]);

  const handleConfirmSubmit = useCallback(async () => {
    if (isSubmitting) {
      return;
    }
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      flushActiveQuestion(false);
      flushStageDuration();
      const submitted = await completeAndSubmitExam();
      submittedRef.current = true;
      setConfirmOpen(false);
      navigate(`/summary/${submitted.id}`, { replace: true });
    } catch (error) {
      console.error('[stage4] Sınav gönderimi başarısız:', error);
      setSubmitError(
        'Başvuru gönderilirken bir sorun oluştu. Bağlantınızı kontrol edip tekrar deneyin.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }, [
    completeAndSubmitExam,
    flushActiveQuestion,
    flushStageDuration,
    isSubmitting,
    navigate,
  ]);

  const stageStats = useMemo(() => {
    const byStage = (stageNum: 2 | 3 | 4) => {
      const list = questions.filter((q) => q.stage === stageNum && q.active);
      const answered = list.filter((q) => hasAnswerContent(draft?.answers[q.id])).length;
      return { total: list.length, answered };
    };
    const s2 = byStage(2);
    const s3 = byStage(3);
    const s4 = byStage(4);
    return {
      stage2: s2,
      stage3: s3,
      stage4: s4,
      total: s2.total + s3.total + s4.total,
      answered: s2.answered + s3.answered + s4.answered,
    };
  }, [draft?.answers, questions]);

  const completedCount = stageStats.stage4.answered;
  const unansweredStage4Count = stageQuestions.length - completedCount;
  const totalUnanswered = stageStats.total - stageStats.answered;
  const isLastQuestion = safeIndex === stageQuestions.length - 1;

  if (!draftActive && !submittedRef.current) {
    return <Navigate to="/" replace />;
  }

  const redactionHeaderSlot =
    activeQuestion?.type === 'redaction' && activeQuestion.source_text_to_redact ? (
      <div className="mb-3 border-l-2 border-[var(--brand-tag)] bg-[var(--bg-elevated)]/60 pl-4 pr-3 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <span className="nav-label-upper text-[var(--ink-muted)]">
            Mevcut Taslak Metin
          </span>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<ArrowDownToLine className="h-3.5 w-3.5" />}
            onClick={handleTransferDraftToEditor}
          >
            Taslak Metni Editöre Aktar
          </Button>
        </div>
        <p className="text-sm leading-relaxed text-[var(--ink-strong)] select-text">
          {activeQuestion.source_text_to_redact}
        </p>
      </div>
    ) : undefined;

  return (
    <AppShell
      currentStage={4}
      maxReachedStage={draft?.current_stage ?? 4}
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
      {/* Üst Görev Seçici ve İlerleme Şeridi */}
      <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 sm:px-6 py-3">
        <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="Zanaat ve devamlılık görevleri"
            className="flex flex-wrap items-center gap-1.5"
          >
            {stageQuestions.map((question, idx) => {
              const isActive = idx === safeIndex;
              const isDone = hasAnswerContent(draft?.answers[question.id]);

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
                  <span className="tabular-nums">{getTaskLabel(question, idx)}</span>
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
                tone={completedCount === stageQuestions.length ? 'success' : 'brand'}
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
                Bölüm 4 / 4 · Aktif Görev Yok
              </p>
              <h1 className="font-serif text-2xl font-bold text-[var(--ink-heading)]">
                Bu bölüm için yayınlanmış görev bulunmuyor
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[var(--ink-body)]">
                Değerlendirme ekibi bu aşamayı boş bırakmış olabilir. Mevcut
                yanıtlarınızla sınavı tamamlayıp gönderebilirsiniz.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="ghost"
                size="md"
                leftIcon={<ArrowLeft className="h-4 w-4" />}
                onClick={() => handleStageSelect(3)}
              >
                Bölüm 3&apos;e Dön
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={handleOpenConfirm}
                rightIcon={<Send className="h-4 w-4" />}
                className="rounded-[4px]"
              >
                Sınavı Tamamla ve Gönder
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col">
          {/* Nötr Soru Başlığı — Bir Kez Söyle Kuralı */}
          <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 sm:px-6 py-4">
            <div className="mx-auto w-full max-w-[1600px]">
              <p className="nav-label-upper text-[var(--ink-muted)] mb-1">
                Bölüm 4 / 4 · {getTaskLabel(activeQuestion, safeIndex)}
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
                editorKey={`${activeQuestion.id}-${editorRevision}`}
                valueHtml={activeAnswer?.rich_text_html ?? ''}
                onChange={handleEditorChange}
                onPasteTelemetry={handlePasteTelemetry}
                placeholder="Çeviri scriptinizi buraya yazın..."
                editorHeaderSlot={redactionHeaderSlot}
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
                    onClick={() => handleStageSelect(3)}
                  >
                    Bölüm 3&apos;e Dön
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    size="md"
                    leftIcon={<ArrowLeft className="h-4 w-4" />}
                    onClick={() => handleSelectQuestion(safeIndex - 1)}
                  >
                    Önceki Görev
                  </Button>
                )}
              </div>

              {isLastQuestion && unansweredStage4Count > 0 && (
                <div
                  role="status"
                  className="inline-flex items-center gap-2 border-l-2 border-[var(--semantic-warning)] pl-3 py-0.5 text-xs text-[var(--semantic-warning)]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold tabular-nums">
                      {unansweredStage4Count} görev
                    </strong>{' '}
                    henüz boş; göndermeden önce kontrol edebilirsiniz.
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
                    Sonraki Görev
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="md"
                    rightIcon={<Send className="h-4 w-4" />}
                    onClick={handleOpenConfirm}
                    className="rounded-[4px]"
                  >
                    Sınavı Tamamla ve Gönder
                  </Button>
                )}
              </div>
            </div>
          </footer>
        </div>
      )}

      {/* Radix UI Gönderim Onay Diyaloğu */}
      <Dialog.Root
        open={confirmOpen}
        onOpenChange={(open) => !isSubmitting && setConfirmOpen(open)}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[8px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] p-6 shadow-2xl focus:outline-none">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
              <div>
                <Dialog.Title className="font-serif text-xl font-bold text-[var(--ink-heading)]">
                  Başvurunu Göndermek Üzeresin
                </Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-[var(--ink-body)]">
                  Gönderim sonrasında yanıtlarında değişiklik yapılamaz.
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  disabled={isSubmitting}
                  aria-label="Kapat"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] text-[var(--ink-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-heading)] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>

            {/* Yanıt Özeti */}
            <div className="py-4 border-b border-[var(--border-subtle)] space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-[var(--ink-body)]">Toplam Cevaplanan Soru</span>
                <span
                  className={[
                    'font-mono text-sm font-bold tabular-nums',
                    totalUnanswered === 0
                      ? 'text-[var(--semantic-success)]'
                      : 'text-[var(--semantic-warning)]',
                  ].join(' ')}
                >
                  {stageStats.answered} / {stageStats.total}
                </span>
              </div>

              <div className="grid grid-cols-3 divide-x divide-[var(--border-subtle)] pt-2 text-center">
                <div>
                  <div className="nav-label-upper text-[var(--ink-muted)]">Bölüm 2</div>
                  <div className="mt-1 font-mono text-sm font-semibold text-[var(--ink-heading)] tabular-nums">
                    {stageStats.stage2.answered}/{stageStats.stage2.total}
                  </div>
                </div>
                <div>
                  <div className="nav-label-upper text-[var(--ink-muted)]">Bölüm 3</div>
                  <div className="mt-1 font-mono text-sm font-semibold text-[var(--ink-heading)] tabular-nums">
                    {stageStats.stage3.answered}/{stageStats.stage3.total}
                  </div>
                </div>
                <div>
                  <div className="nav-label-upper text-[var(--ink-muted)]">Bölüm 4</div>
                  <div className="mt-1 font-mono text-sm font-semibold text-[var(--ink-heading)] tabular-nums">
                    {stageStats.stage4.answered}/{stageStats.stage4.total}
                  </div>
                </div>
              </div>
            </div>

            {totalUnanswered > 0 && (
              <div className="mt-4 flex items-start gap-2.5 border-l-2 border-[var(--semantic-warning)] pl-3 py-0.5 text-xs leading-relaxed text-[var(--semantic-warning)]">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong className="font-semibold tabular-nums">{totalUnanswered}</strong>{' '}
                  soru boş görünüyor. İstersen geri dönüp tamamlayabilir veya mevcut
                  haliyle gönderebilirsin.
                </span>
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 border-l-2 border-[var(--semantic-error)] pl-3 py-0.5 text-xs text-[var(--semantic-error)]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
              <Dialog.Close asChild>
                <Button variant="secondary" disabled={isSubmitting}>
                  Geri Dön ve Kontrol Et
                </Button>
              </Dialog.Close>
              <Button
                variant="primary"
                loading={isSubmitting}
                leftIcon={<CheckCircle2 className="h-4 w-4" />}
                onClick={handleConfirmSubmit}
                className="rounded-[4px]"
              >
                Onayla ve Gönder
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </AppShell>
  );
}
