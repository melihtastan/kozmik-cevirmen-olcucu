import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { AppShell, Button } from '@/components/ui';
import { useExamSession } from '@/hooks/useExamSession';
import type { ExamDraftState, SaveStatus } from '@/types/schema';

interface StageOverviewItem {
  number: string;
  title: string;
  duration: string;
  description: string;
}

const STAGE_OVERVIEW: readonly StageOverviewItem[] = [
  {
    number: '01',
    title: 'Profil & Ekip Uyumu',
    duration: '3–5 dk',
    description:
      'Deneyim geçmişiniz, hakim olduğunuz evrenler, tercih ettiğiniz türler ve haftalık kapasiteniz.',
  },
  {
    number: '02',
    title: 'Çeviri Arketipi',
    duration: '5–7 dk',
    description:
      'Doğru ya da yanlış olmayan panellerde doğal çeviri refleksinizi ve üslup eğiliminizi ortaya çıkarın.',
  },
  {
    number: '03',
    title: 'Kademeli Çeviri',
    duration: '15–20 dk',
    description:
      'Gündelik diyalogdan teknik jargona ilerleyen bölünmüş ekranda çizgi roman script çevirisi.',
  },
  {
    number: '04',
    title: 'Zanaat & Devamlılık',
    duration: '10–15 dk',
    description:
      'Ardışık panellerde terim tutarlılığı, görsel bağlam takibi ve mevcut taslak üzerinde redaksiyon.',
  },
] as const;

const STAGE_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: 'Bölüm 1 — Profil',
  2: 'Bölüm 2 — Arketip',
  3: 'Bölüm 3 — Kademeli Çeviri',
  4: 'Bölüm 4 — Zanaat & Devamlılık',
};

function getResumeRoute(draft: ExamDraftState): string {
  if (!draft.guide_acknowledged) {
    return '/guide';
  }
  switch (draft.current_stage) {
    case 1:
      return '/exam/profile';
    case 2:
      return '/exam/archetype';
    case 3:
      return '/exam/translation';
    case 4:
      return '/exam/continuity';
    default:
      return '/exam/profile';
  }
}

export function WelcomePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    questions,
    questionsLoading,
    draft,
    hasExistingDraft,
    saveStatus,
    startNewExam,
    resetDraft,
    refreshQuestions,
  } = useExamSession();

  useEffect(() => {
    void refreshQuestions();
  }, [refreshQuestions]);

  const urlCode = (searchParams.get('code') ?? '').trim().toUpperCase();
  const [inviteCode, setInviteCode] = useState(urlCode);
  const [starting, setStarting] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (urlCode) {
      setInviteCode(urlCode);
      setErrorMessage(null);
    }
  }, [urlCode]);

  const mappedSaveStatus: SaveStatus =
    saveStatus === 'local-only' ? 'offline' : saveStatus;

  const activeDraft =
    hasExistingDraft && draft && draft.status === 'draft' && Boolean(draft.invite_code)
      ? draft
      : null;

  const answeredCount = activeDraft ? Object.keys(activeDraft.answers).length : 0;
  const resumeLabel = activeDraft
    ? !activeDraft.guide_acknowledged
      ? 'Format Rehberi'
      : STAGE_LABELS[activeDraft.current_stage]
    : '';

  const isBankEmpty = !questionsLoading && questions.length === 0;

  const handleStart = async (event?: FormEvent) => {
    event?.preventDefault();
    const normalized = inviteCode.trim().toUpperCase();

    if (!normalized) {
      setErrorMessage('Lütfen sınavı başlatmak için davet kodunuzu girin.');
      return;
    }

    setErrorMessage(null);
    setStarting(true);
    try {
      await startNewExam(normalized);
      setConfirmingReset(false);
      navigate('/guide');
    } catch (error) {
      const message =
        error instanceof Error && error.message.trim().length > 0
          ? error.message
          : 'Davet kodu doğrulanamadı. Lütfen kodu kontrol edip tekrar deneyin.';
      setErrorMessage(message);
    } finally {
      setStarting(false);
    }
  };

  const handleResume = () => {
    if (!activeDraft) return;
    navigate(getResumeRoute(activeDraft));
  };

  const handleResetOnly = () => {
    resetDraft();
    setConfirmingReset(false);
  };

  return (
    <AppShell
      saveStatus={activeDraft ? mappedSaveStatus : undefined}
      onBrandClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      headerRight={
        <Link
          to="/admin/login"
          className="nav-label-upper text-[var(--ink-strong)] hover:text-[var(--ink-heading)] transition-colors whitespace-nowrap"
        >
          Yönetici Girişi
        </Link>
      }
    >
      <div className="flex flex-col">
        {/* Yarım Kalan Geçerli Taslak Şeridi */}
        {activeDraft && activeDraft.invite_code && (
          <div
            role="region"
            aria-label="Yarım kalan sınav oturumu"
            className="mb-10 flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-sm text-[var(--ink-strong)]">
              Yarım kalan oturumunuz var
              <span className="mx-2 text-[var(--ink-subtle)]">·</span>
              <span className="font-mono text-xs font-semibold tracking-[0.04em] text-[var(--brand-tag)]">
                {activeDraft.invite_code}
              </span>
              <span className="mx-2 text-[var(--ink-subtle)]">·</span>
              <span className="text-[var(--ink-muted)]">
                {resumeLabel}
                {answeredCount > 0 ? ` (${answeredCount} yanıt)` : ''}
              </span>
            </p>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleResume}
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-[var(--link-rest)] hover:text-[var(--link-hover)] transition-colors cursor-pointer"
              >
                Kaldığın Yerden Devam Et
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <span className="text-[var(--border-strong)]" aria-hidden="true">
                /
              </span>

              {!confirmingReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmingReset(true)}
                  className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-[0.08em] text-[var(--ink-muted)] hover:text-[var(--semantic-error)] transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Sıfırla
                </button>
              ) : (
                <span className="inline-flex items-center gap-2 text-xs">
                  <span className="text-[var(--semantic-warning)]">Emin misiniz?</span>
                  <button
                    type="button"
                    onClick={handleResetOnly}
                    className="font-bold uppercase tracking-[0.06em] text-[var(--semantic-error)] hover:underline cursor-pointer"
                  >
                    Evet, Sıfırla
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingReset(false)}
                    className="font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-heading)] cursor-pointer"
                  >
                    Vazgeç
                  </button>
                </span>
              )}
            </div>
          </div>
        )}

        {/* Açık Tuval Editoryal Hero */}
        <section aria-labelledby="welcome-hero-heading" className="pt-4 pb-12 sm:pt-8 sm:pb-14">
          <p className="nav-label-upper text-[var(--ink-muted)] mb-4">
            ÇİZGİ ROMAN ÇEVİRMEN DEĞERLENDİRME
          </p>
          <h1
            id="welcome-hero-heading"
            className="max-w-3xl font-serif text-3xl sm:text-[2.6rem] font-bold leading-[1.18] tracking-[-0.02em] text-[var(--ink-heading)]"
          >
            Yalnızca metni değil, sayfanın bütününü okuyabilen çevirmenler için.
          </h1>
          <p className="mt-5 max-w-2xl font-light text-lg sm:text-xl leading-relaxed text-[var(--ink-body)]">
            Dil ve üslup sezginizle birlikte balonlamacıya teslim edilen doküman özeninizi
            ölçen dört aşamalı değerlendirme.
          </p>
        </section>

        {/* Zorunlu Davet Kodu Giriş Bandı */}
        <section
          aria-labelledby="invite-gate-label"
          className="border-t border-b border-[var(--border-subtle)] py-8 sm:py-9"
        >
          <form onSubmit={(e) => void handleStart(e)} noValidate className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <label
                id="invite-gate-label"
                htmlFor="invite-code-input"
                className="nav-label-upper text-[var(--ink-strong)]"
              >
                DAVET KODU (ZORUNLU)
              </label>
              <p id="invite-gate-hint" className="text-sm text-[var(--ink-muted)]">
                Bu sınav yalnızca inceleme ekibinin oluşturduğu davet koduyla başlatılabilir.
              </p>
            </div>

            <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-stretch">
              <input
                id="invite-code-input"
                type="text"
                value={inviteCode}
                onChange={(e) => {
                  setInviteCode(e.target.value.toUpperCase());
                  if (errorMessage) setErrorMessage(null);
                }}
                aria-describedby="invite-gate-hint invite-gate-error"
                aria-invalid={Boolean(errorMessage) || undefined}
                placeholder="KCR-000-000"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className={[
                  'h-11 w-full sm:max-w-xs rounded-[4px] border bg-[var(--bg-elevated)] px-4 font-mono text-sm font-medium uppercase tracking-[0.1em] text-[var(--ink-heading)] placeholder:text-[var(--ink-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]/40 transition-colors',
                  errorMessage
                    ? 'border-[var(--semantic-error)]'
                    : 'border-[var(--border-strong)] focus:border-[var(--brand-tag)]',
                ].join(' ')}
              />

              <Button
                type="submit"
                variant="primary"
                size="md"
                loading={starting}
                rightIcon={<ArrowRight className="h-4 w-4" />}
                className="h-11 rounded-[4px] px-6 font-bold whitespace-nowrap"
              >
                Kodu Doğrula ve Başla
              </Button>

              <span className="hidden sm:inline-flex items-center font-mono text-xs text-[var(--ink-muted)] tabular-nums sm:ml-2">
                Toplam ~35–45 dk
              </span>
            </div>

            {errorMessage && (
              <p
                id="invite-gate-error"
                role="alert"
                className="mt-1 text-xs font-medium text-[var(--semantic-error)]"
              >
                {errorMessage}
              </p>
            )}

            {isBankEmpty && (
              <div
                role="status"
                className="mt-4 flex flex-col gap-2 border-l-2 border-[var(--semantic-warning)] pl-4 py-1 text-sm text-[var(--ink-body)] sm:flex-row sm:items-center sm:justify-between"
              >
                <p>
                  Sınav soru bankası henüz yönetici tarafından yayınlanmadı. Yöneticiyseniz{' '}
                  <strong className="font-semibold text-[var(--ink-strong)]">
                    Admin Paneli → Soru CMS
                  </strong>{' '}
                  üzerinden soruları ekleyebilirsiniz.
                </p>
                <Link
                  to="/admin/login"
                  className="shrink-0 text-xs font-bold uppercase tracking-[0.08em] text-[var(--link-rest)] hover:text-[var(--link-hover)] transition-colors"
                >
                  Admin Paneline Git
                </Link>
              </div>
            )}
          </form>
        </section>

        {/* Letterboxd Editoryal 4 Aşama İndeksi */}
        <section aria-labelledby="exam-stages-heading" className="pt-12 pb-10 sm:pt-14">
          <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="exam-stages-heading"
              className="nav-label-upper text-[var(--ink-muted)]"
            >
              Sınav Akışı — 4 Aşama
            </h2>
            <span className="text-xs text-[var(--ink-muted)]">
              Başlamadan önce kısa bir doküman format rehberi açılır.
            </span>
          </div>

          <ol className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
            {STAGE_OVERVIEW.map((stage) => (
              <li
                key={stage.number}
                className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-12 sm:items-baseline sm:gap-6"
              >
                <span className="font-mono text-xs font-semibold text-[var(--ink-muted)] tabular-nums sm:col-span-1">
                  {stage.number}
                </span>

                <div className="sm:col-span-9">
                  <h3 className="font-serif text-lg font-bold leading-snug text-[var(--ink-heading)]">
                    {stage.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--ink-body)]">
                    {stage.description}
                  </p>
                </div>

                <span className="font-mono text-xs text-[var(--ink-muted)] tabular-nums sm:col-span-2 sm:text-right">
                  {stage.duration}
                </span>
              </li>
            ))}
          </ol>
        </section>

        {/* İnce Hairline Footer */}
        <footer className="flex flex-col gap-3 pt-4 pb-6 text-xs text-[var(--ink-muted)] sm:flex-row sm:items-center sm:justify-between">
          <p>Geri sayım yoktur; sessiz kronometre yalnızca aşama hızını kaydeder.</p>
          <Link
            to="/admin/login"
            className="text-[var(--link-rest)] hover:text-[var(--link-hover)] transition-colors w-fit"
          >
            Yönetici Girişi
          </Link>
        </footer>
      </div>
    </AppShell>
  );
}
