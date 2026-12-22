import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { ComicViewer } from '@/components/exam';
import { AppShell, Button, ProgressBar, type ExamStage } from '@/components/ui';
import { useExamSession } from '@/hooks/useExamSession';
import { useQuestionTimer } from '@/hooks/useQuestionTimer';
import type { AnswerDoc, SaveStatus } from '@/types/schema';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

function stageToRoute(stage: ExamStage): string {
  switch (stage) {
    case 1:
      return '/exam/profile';
    case 2:
      return '/exam/archetype';
    case 3:
      return '/exam/translation';
    case 4:
      return '/exam/continuity';
  }
}

export function ArchetypeStagePage() {
  const navigate = useNavigate();
  const {
    questions,
    questionsLoading,
    draft,
    saveStatus,
    upsertAnswer,
    addStageDuration,
    setCurrentStage,
  } = useExamSession();

  const stage2Questions = useMemo(
    () =>
      questions
        .filter((q) => q.stage === 2 && q.type === 'archetype_mcq' && q.active)
        .sort((a, b) => a.order - b.order),
    [questions],
  );

  const hasStage3 = useMemo(
    () => questions.some((q) => q.stage === 3 && q.active),
    [questions],
  );
  const hasStage4 = useMemo(
    () => questions.some((q) => q.stage === 4 && q.active),
    [questions],
  );

  const [currentIndex, setCurrentIndex] = useState(0);
  const draftActive = Boolean(draft && draft.status === 'draft' && draft.invite_code);

  const safeIndex = Math.min(
    Math.max(0, currentIndex),
    Math.max(0, stage2Questions.length - 1),
  );
  const currentQuestion = stage2Questions[safeIndex];
  const existingAnswer = currentQuestion
    ? draft?.answers[currentQuestion.id]
    : undefined;

  const { getSnapshot } = useQuestionTimer({
    questionId: currentQuestion?.id ?? 'stage2-idle',
    initialDurationSec: existingAnswer?.duration_sec ?? 0,
    initialBlurCount: existingAnswer?.tab_blur_count ?? 0,
    enabled: draftActive && Boolean(currentQuestion),
  });

  const stageStartMsRef = useRef<number>(Date.now());
  const flushStage2Duration = useCallback(() => {
    const now = Date.now();
    const deltaSec = Math.floor((now - stageStartMsRef.current) / 1000);
    if (deltaSec > 0) {
      stageStartMsRef.current = now;
      addStageDuration(2, deltaSec);
    }
  }, [addStageDuration]);

  const currentQuestionRef = useRef(currentQuestion);
  currentQuestionRef.current = currentQuestion;
  const existingAnswerRef = useRef(existingAnswer);
  existingAnswerRef.current = existingAnswer;
  const getSnapshotRef = useRef(getSnapshot);
  getSnapshotRef.current = getSnapshot;
  const upsertAnswerRef = useRef(upsertAnswer);
  upsertAnswerRef.current = upsertAnswer;

  const persistCurrentQuestion = useCallback((overrideOptionId?: string) => {
    const q = currentQuestionRef.current;
    if (!q) return;

    const prev = existingAnswerRef.current;
    const selected = overrideOptionId ?? prev?.selected_option;
    const snap = getSnapshotRef.current();

    if (!selected && snap.duration_sec === 0 && snap.tab_blur_count === 0) {
      return;
    }

    const payload: AnswerDoc = {
      question_id: q.id,
      stage: 2,
      type: 'archetype_mcq',
      selected_option: selected,
      duration_sec: snap.duration_sec,
      paste_events_count: 0,
      pasted_char_count: 0,
      pasted_char_ratio: 0,
      tab_blur_count: snap.tab_blur_count,
      updated_at: new Date().toISOString(),
    };
    upsertAnswerRef.current(payload);
  }, []);

  useEffect(() => {
    stageStartMsRef.current = Date.now();
    return () => {
      if (draftActive) {
        persistCurrentQuestion();
        flushStage2Duration();
      }
    };
  }, [draftActive, flushStage2Duration, persistCurrentQuestion]);

  if (!draftActive) {
    return <Navigate to="/" replace />;
  }

  const mappedSaveStatus: SaveStatus =
    saveStatus === 'local-only' ? 'offline' : saveStatus;

  const answeredCount = stage2Questions.filter((q) =>
    Boolean(draft?.answers[q.id]?.selected_option),
  ).length;
  const allAnswered =
    stage2Questions.length > 0 && answeredCount === stage2Questions.length;
  const firstUnansweredIndex = stage2Questions.findIndex(
    (q) => !draft?.answers[q.id]?.selected_option,
  );

  const goToIndex = (targetIndex: number) => {
    if (
      targetIndex === safeIndex ||
      targetIndex < 0 ||
      targetIndex >= stage2Questions.length
    ) {
      return;
    }
    persistCurrentQuestion();
    setCurrentIndex(targetIndex);
  };

  const handleSelectOption = (optionId: string) => {
    persistCurrentQuestion(optionId);
  };

  const handleOptionKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    const options = currentQuestion?.options ?? [];
    if (options.length === 0) return;

    let nextIdx: number | null = null;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      nextIdx = (idx + 1) % options.length;
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + options.length) % options.length;
    }

    if (nextIdx !== null) {
      e.preventDefault();
      const targetOption = options[nextIdx];
      handleSelectOption(targetOption.id);
      const targetEl = document.getElementById(
        `mcq-opt-${currentQuestion.id}-${targetOption.id}`,
      );
      targetEl?.focus();
    }
  };

  const handleStageSelect = (stage: ExamStage) => {
    persistCurrentQuestion();
    flushStage2Duration();
    navigate(stageToRoute(stage));
  };

  const handleAdvanceNext = (target: 3 | 4 = 3) => {
    persistCurrentQuestion();
    flushStage2Duration();
    const nextStage = (
      draft && draft.current_stage > target ? draft.current_stage : target
    ) as ExamStage;
    setCurrentStage(nextStage);
    navigate(stageToRoute(target));
  };

  return (
    <AppShell
      currentStage={2}
      maxReachedStage={draft?.current_stage ?? 2}
      onStageSelect={handleStageSelect}
      saveStatus={mappedSaveStatus}
      onBrandClick={() => {
        persistCurrentQuestion();
        flushStage2Duration();
        navigate('/');
      }}
    >
      <div className="flex flex-col">
        {/* Başlık */}
        <header className="pb-6 border-b border-[var(--border-subtle)]">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="nav-label-upper text-[var(--ink-muted)] mb-2">
                Bölüm 2 / 4
              </p>
              <h1 className="font-serif text-3xl sm:text-[2.2rem] font-bold leading-[1.18] tracking-[-0.02em] text-[var(--ink-heading)]">
                Doğal Çeviri Refleksi
              </h1>
            </div>
            {stage2Questions.length > 0 && (
              <span className="font-mono text-xs text-[var(--ink-muted)] tabular-nums">
                Yanıtlanan: {answeredCount} / {stage2Questions.length}
              </span>
            )}
          </div>
          <p className="mt-2.5 max-w-2xl text-sm sm:text-[0.95rem] leading-relaxed text-[var(--ink-body)]">
            Bu bölümde doğru ya da yanlış cevap yoktur; panelleri okuyup size en doğal
            gelen çeviri refleksini seçin.
          </p>
        </header>

        {/* Yüklenme / Boş Durum */}
        {questionsLoading ? (
          <div className="py-10 animate-pulse space-y-6">
            <div className="h-3 w-48 rounded bg-[var(--bg-elevated)]" />
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="h-72 rounded-[4px] bg-[var(--bg-well)] lg:col-span-6" />
              <div className="flex flex-col gap-3 lg:col-span-6">
                <div className="h-20 rounded-[4px] bg-[var(--bg-elevated)]" />
                <div className="h-20 rounded-[4px] bg-[var(--bg-elevated)]" />
                <div className="h-20 rounded-[4px] bg-[var(--bg-elevated)]" />
              </div>
            </div>
          </div>
        ) : stage2Questions.length === 0 ? (
          <div className="py-12 flex flex-col gap-6 max-w-xl">
            <div className="border-l-2 border-[var(--brand-tag)] pl-5 py-1">
              <p className="nav-label-upper text-[var(--ink-muted)] mb-1">
                Aktif Soru Yok
              </p>
              <h2 className="font-serif text-xl font-bold text-[var(--ink-heading)]">
                Bölüm 2 için yayınlanmış soru bulunmuyor
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--ink-body)]">
                {hasStage3 || hasStage4
                  ? 'Değerlendirme ekibi bu aşamayı boş bırakmış olabilir. Sınavınıza sonraki bölümden devam edebilirsiniz.'
                  : 'Soru bankasında henüz aktif soru bulunmuyor. Yönetici soruları yayınladığında tekrar başlayabilirsiniz.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="ghost"
                size="md"
                leftIcon={<ArrowLeft className="h-4 w-4" />}
                onClick={() => handleStageSelect(1)}
              >
                Bölüm 1: Profil
              </Button>

              {hasStage3 ? (
                <Button
                  variant="primary"
                  size="md"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  onClick={() => handleAdvanceNext(3)}
                  className="rounded-[4px]"
                >
                  Bölüm 3&apos;e Geç
                </Button>
              ) : hasStage4 ? (
                <Button
                  variant="primary"
                  size="md"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  onClick={() => handleAdvanceNext(4)}
                  className="rounded-[4px]"
                >
                  Bölüm 4&apos;e Geç
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => navigate('/')}
                  className="rounded-[4px]"
                >
                  Ana Sayfaya Dön
                </Button>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* İlerleme ve Numaralı Gezgin */}
            <div className="py-5 border-b border-[var(--border-subtle)] flex flex-col gap-3">
              <ProgressBar
                value={safeIndex + 1}
                max={stage2Questions.length}
                label={`Soru ${safeIndex + 1} / ${stage2Questions.length}`}
                valueText={`%${Math.round((answeredCount / stage2Questions.length) * 100)} tamamlandı`}
                showValue
                size="sm"
              />
              <nav aria-label="Bölüm 2 soruları" className="flex flex-wrap gap-1.5">
                {stage2Questions.map((q, idx) => {
                  const isCurrent = idx === safeIndex;
                  const isAnswered = Boolean(draft?.answers[q.id]?.selected_option);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => goToIndex(idx)}
                      aria-current={isCurrent ? 'step' : undefined}
                      aria-label={`Soru ${idx + 1}${isAnswered ? ' (yanıtlandı)' : ' (yanıtlanmadı)'}`}
                      className={[
                        'inline-flex h-8 min-w-[2.25rem] items-center justify-center gap-1 rounded-[4px] border px-2 font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer',
                        isCurrent
                          ? 'border-[var(--brand-tag)] bg-[var(--bg-elevated)] text-[var(--ink-heading)]'
                          : isAnswered
                            ? 'border-[var(--semantic-success)]/40 text-[var(--semantic-success)] hover:border-[var(--semantic-success)]/70'
                            : 'border-[var(--border-subtle)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-heading)]',
                      ].join(' ')}
                    >
                      <span>{idx + 1}</span>
                      {isAnswered && !isCurrent && (
                        <Check className="h-3 w-3 shrink-0" strokeWidth={2.75} aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Panel ve Seçenekler */}
            {currentQuestion && (
              <div className="py-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
                <div className="lg:col-span-6">
                  <ComicViewer
                    imageUrls={currentQuestion.image_urls}
                    title={currentQuestion.title}
                    compact
                  />
                </div>

                <div className="flex flex-col gap-5 lg:col-span-6">
                  <div>
                    <h2 className="font-serif text-xl font-bold text-[var(--ink-heading)]">
                      {currentQuestion.title}
                    </h2>
                    {currentQuestion.prompt_note && (
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-body)]">
                        {currentQuestion.prompt_note}
                      </p>
                    )}
                  </div>

                  {/* Şıklarda arketip ipucu kesinlikle yok */}
                  <div
                    role="radiogroup"
                    aria-label={`${currentQuestion.title} çeviri seçenekleri`}
                    className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]"
                  >
                    {(currentQuestion.options ?? []).map((option, idx) => {
                      const isSelected = existingAnswer?.selected_option === option.id;
                      const letter = OPTION_LETTERS[idx] ?? option.id.toUpperCase();

                      return (
                        <button
                          key={option.id}
                          id={`mcq-opt-${currentQuestion.id}-${option.id}`}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => handleSelectOption(option.id)}
                          onKeyDown={(e) => handleOptionKeyDown(e, idx)}
                          className={[
                            'group flex w-full items-start gap-4 py-4 px-3 -mx-3 rounded-[4px] text-left transition-colors duration-150 cursor-pointer border-l-2',
                            isSelected
                              ? 'border-l-[var(--brand-tag)] bg-[var(--bg-elevated)]/70 text-[var(--ink-heading)]'
                              : 'border-l-transparent bg-transparent text-[var(--ink-strong)] hover:bg-[var(--bg-elevated)]/40',
                          ].join(' ')}
                        >
                          <span
                            aria-hidden="true"
                            className={[
                              'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[3px] border font-mono text-xs font-bold transition-colors',
                              isSelected
                                ? 'border-[var(--brand-tag)] bg-[var(--brand-primary)] text-white'
                                : 'border-[var(--border-strong)] text-[var(--ink-muted)] group-hover:text-[var(--ink-heading)]',
                            ].join(' ')}
                          >
                            {isSelected ? (
                              <Check className="h-3.5 w-3.5" strokeWidth={2.75} />
                            ) : (
                              letter
                            )}
                          </span>
                          <span className="text-[0.95rem] leading-relaxed">
                            {option.text}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <Button
                      variant="secondary"
                      size="md"
                      disabled={safeIndex === 0}
                      leftIcon={<ArrowLeft className="h-4 w-4" />}
                      onClick={() => goToIndex(safeIndex - 1)}
                    >
                      Önceki Panel
                    </Button>

                    {safeIndex < stage2Questions.length - 1 ? (
                      <Button
                        variant={existingAnswer?.selected_option ? 'primary' : 'secondary'}
                        size="md"
                        rightIcon={<ArrowRight className="h-4 w-4" />}
                        onClick={() => goToIndex(safeIndex + 1)}
                        className="rounded-[4px]"
                      >
                        Sonraki Panel
                      </Button>
                    ) : !allAnswered && firstUnansweredIndex !== -1 ? (
                      <Button
                        variant="secondary"
                        size="md"
                        onClick={() => goToIndex(firstUnansweredIndex)}
                      >
                        Yanıtlanmayan Soruya Git ({firstUnansweredIndex + 1})
                      </Button>
                    ) : (
                      <span className="text-xs font-medium text-[var(--semantic-success)]">
                        Tüm paneller yanıtlandı
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Bölüm Geçiş Çubuğu */}
            <div className="flex flex-col-reverse gap-3 border-t border-[var(--border-subtle)] pt-6 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <Button
                variant="ghost"
                size="md"
                leftIcon={<ArrowLeft className="h-4 w-4" />}
                onClick={() => {
                  persistCurrentQuestion();
                  flushStage2Duration();
                  navigate('/exam/profile');
                }}
              >
                Bölüm 1: Profil
              </Button>

              <div className="flex flex-col items-stretch gap-1.5 sm:items-end">
                <Button
                  variant="primary"
                  size="lg"
                  disabled={!allAnswered}
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  onClick={() => handleAdvanceNext(3)}
                  className="rounded-[4px]"
                >
                  Bölüm 3: Kademeli Çeviriye Geç
                </Button>
                {!allAnswered && (
                  <p className="text-xs text-[var(--ink-muted)] sm:text-right">
                    Devam etmek için kalan{' '}
                    <span className="font-mono tabular-nums">
                      {stage2Questions.length - answeredCount}
                    </span>{' '}
                    paneli yanıtlayın.
                  </p>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
