import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Check, Copy, Home } from 'lucide-react';
import { ArchetypeHeroCard } from '@/components/summary/ArchetypeHeroCard';
import { FormatOverviewCard } from '@/components/summary/FormatOverviewCard';
import { TelemetryTransparencyCard } from '@/components/summary/TelemetryTransparencyCard';
import { AppShell, Button } from '@/components/ui';
import { aggregateFormatOverview } from '@/lib/formatAnalyzer';
import { loadSubmissionById } from '@/lib/submissionRepository';
import {
  computeWritingPaceWpm,
  formatDurationTr,
} from '@/lib/telemetryAggregator';
import type {
  AnswerDoc,
  ArchetypeResult,
  FormatOverview,
  SubmissionDoc,
} from '@/types/schema';

const FALLBACK_ARCHETYPE: ArchetypeResult = {
  primary: 'hybrid',
  title_tr: 'Esnek / Hibrit',
  percentages: { archivist: 33, balanced: 34, localizer: 33 },
  summary_tr:
    'Üslup profilin dengeli bir dağılım gösteriyor. İnceleme ekibi çevirilerini tüm kriterler üzerinden detaylı olarak değerlendirecektir.',
  ideal_genres_tr: 'Çok karakterli ekip serileri, antolojiler ve ton geçişleri yüksek yapımlar.',
};

const RUBRIC_CRITERIA = [
  {
    title: 'Anlam Doğruluğu',
    desc: 'Kaynak metnin ve görsel bağlamın eksiksiz, doğru biçimde aktarılması.',
  },
  {
    title: 'Türkçe Akıcılık',
    desc: 'Doğal konuşma ritmi, dil bilgisi ve kulağa çeviri kokmayan ifade gücü.',
  },
  {
    title: 'Üslup & Ton Uyumu',
    desc: 'Karakter sesleri, mizah, jargon ve anlatıcı atmosferinin korunması.',
  },
  {
    title: 'Doküman & Biçimlendirme Özeni',
    desc: 'Vurgu, renk kodlaması, etiket ve okuma sırasının balonlamacıya uygun teslimi.',
  },
  {
    title: 'Devamlılık',
    desc: 'Ardışık panellerde hitap, terminoloji ve anlatım tutarlılığı.',
  },
] as const;

function formatSubmittedDate(value: string | number | undefined): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function SummaryPage() {
  const { submissionId } = useParams<{ submissionId: string }>();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    submission: SubmissionDoc;
    answers: Record<string, AnswerDoc>;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    if (!submissionId) {
      setData(null);
      setLoading(false);
      return;
    }

    loadSubmissionById(submissionId)
      .then((result) => {
        if (!cancelled) {
          setData(result);
        }
      })
      .catch((error) => {
        console.warn('[summary] Başvuru yüklenemedi:', error);
        if (!cancelled) {
          setData(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [submissionId]);

  const handleCopyLink = useCallback(async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      try {
        const input = document.createElement('input');
        input.value = url;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2400);
      } catch {
        setCopied(false);
      }
    }
  }, []);

  const computed = useMemo(() => {
    if (!data) {
      return null;
    }

    const { submission, answers } = data;
    const durations = submission.telemetry_summary.stage_durations_sec;
    const stageTotal =
      durations.stage1 + durations.stage2 + durations.stage3 + durations.stage4;
    const totalDurationSec = Math.max(submission.total_duration_sec, stageTotal);

    const richDurationSec = durations.stage3 + durations.stage4;
    const fallbackRichDuration = Object.values(answers)
      .filter((a) => a.stage === 3 || a.stage === 4)
      .reduce((sum, a) => sum + Math.max(0, a.duration_sec), 0);
    const effectiveRichDuration =
      richDurationSec > 0 ? richDurationSec : fallbackRichDuration;

    const writingPaceWpm = computeWritingPaceWpm(answers, effectiveRichDuration);

    const richQuestionIds = Object.values(answers)
      .filter((a) => a.stage === 3 || a.stage === 4)
      .map((a) => a.question_id);

    const formatOverview: FormatOverview =
      submission.format_overview ?? aggregateFormatOverview(answers, richQuestionIds);

    const archetype: ArchetypeResult = submission.archetype_result ?? FALLBACK_ARCHETYPE;

    const barMax = Math.max(
      1,
      durations.stage1,
      durations.stage2,
      durations.stage3,
      durations.stage4,
    );

    const stageRows = [
      {
        key: 'stage1',
        label: 'Bölüm 1 — Profil & Ekip Uyumu',
        sec: durations.stage1,
        barPct: Math.round((durations.stage1 / barMax) * 100),
      },
      {
        key: 'stage2',
        label: 'Bölüm 2 — Çeviri Arketipi',
        sec: durations.stage2,
        barPct: Math.round((durations.stage2 / barMax) * 100),
      },
      {
        key: 'stage3',
        label: 'Bölüm 3 — Kademeli Çeviri',
        sec: durations.stage3,
        barPct: Math.round((durations.stage3 / barMax) * 100),
      },
      {
        key: 'stage4',
        label: 'Bölüm 4 — Zanaat & Devamlılık',
        sec: durations.stage4,
        barPct: Math.round((durations.stage4 / barMax) * 100),
      },
    ];

    return {
      totalDurationSec,
      writingPaceWpm,
      formatOverview,
      archetype,
      stageRows,
      submittedLabel: formatSubmittedDate(submission.submitted_at),
    };
  }, [data]);

  if (loading) {
    return (
      <AppShell onBrandClick={() => navigate('/')}>
        <div className="space-y-10" aria-busy="true" aria-label="Özet kartı yükleniyor">
          <div className="h-80 rounded-[20px] bg-[var(--bg-surface)] animate-pulse" />
          <div className="h-44 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
            <div className="h-56 bg-[var(--bg-surface)] animate-pulse" />
            <div className="h-56 bg-[var(--bg-surface)] animate-pulse" />
          </div>
        </div>
      </AppShell>
    );
  }

  if (!data || !computed) {
    return (
      <AppShell onBrandClick={() => navigate('/')}>
        <div className="mx-auto max-w-lg py-12 flex flex-col gap-5">
          <div className="border-l-2 border-[var(--semantic-warning)] pl-5 py-1">
            <p className="nav-label-upper text-[var(--ink-muted)] mb-1">
              Kayıt Bulunamadı
            </p>
            <h1 className="font-serif text-2xl font-bold text-[var(--ink-heading)]">
              Özet Kartı Bulunamadı
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--ink-body)]">
              Bu başvuru kimliğine ait bir kayıt bulunamadı veya bu cihazda saklanmıyor.
            </p>
            {submissionId && (
              <p className="mt-2 font-mono text-xs text-[var(--ink-muted)]">
                ID: {submissionId}
              </p>
            )}
          </div>
          <Button
            variant="primary"
            leftIcon={<Home className="h-4 w-4" />}
            onClick={() => navigate('/')}
            className="w-fit rounded-[4px]"
          >
            Ana Sayfaya Dön
          </Button>
        </div>
      </AppShell>
    );
  }

  const { submission } = data;
  const { candidate_profile: profile } = submission;

  return (
    <AppShell
      onBrandClick={() => navigate('/')}
      headerRight={
        <button
          type="button"
          onClick={() => navigate('/')}
          className="nav-label-upper text-[var(--ink-strong)] hover:text-[var(--ink-heading)] transition-colors cursor-pointer"
        >
          Ana Sayfa
        </button>
      }
    >
      <div className="flex flex-col">
        {/* 1. ÇEVİRİ ARKETİPİN (Discord Solid Artifact Hero) */}
        <div className="pb-12">
          <ArchetypeHeroCard
            archetype={computed.archetype}
            candidateName={profile.full_name}
            nickname={profile.nickname}
            inviteCode={submission.invite_code}
          />
        </div>

        {/* 2. HIZ VE RİTİM İSTATİSTİĞİ (Letterboxd Editoryal Hairline Bölümü) */}
        <section
          aria-labelledby="pace-stats-title"
          className="py-10 border-t border-[var(--border-subtle)]"
        >
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between mb-8">
            <div>
              <p className="nav-label-upper text-[var(--ink-muted)] mb-1.5">
                Bölüm 1–4 Süre Analizi
              </p>
              <h2
                id="pace-stats-title"
                className="font-serif text-2xl font-bold text-[var(--ink-heading)]"
              >
                Hız ve Ritim İstatistiği
              </h2>
            </div>

            <div className="flex flex-wrap gap-x-10 gap-y-4">
              <div>
                <p className="nav-label-upper text-[var(--ink-muted)] mb-1">
                  Toplam Süre
                </p>
                <p className="font-mono text-2xl sm:text-3xl font-bold text-[var(--ink-heading)] tabular-nums">
                  {formatDurationTr(computed.totalDurationSec)}
                </p>
              </div>
              <div>
                <p className="nav-label-upper text-[var(--ink-muted)] mb-1">
                  Yazım Temposu
                </p>
                <p className="font-mono text-2xl sm:text-3xl font-bold text-[var(--ink-heading)] tabular-nums">
                  {computed.writingPaceWpm > 0
                    ? `${computed.writingPaceWpm} k/dk`
                    : '—'}
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
            {computed.stageRows.map((row) => (
              <div
                key={row.key}
                className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-12 sm:items-center sm:gap-6"
              >
                <span className="text-sm font-medium text-[var(--ink-strong)] sm:col-span-5">
                  {row.label}
                </span>
                <div className="sm:col-span-5">
                  <div
                    className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[var(--bg-elevated)]"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full bg-[var(--brand-primary)] transition-[width] duration-500 ease-out"
                      style={{
                        width: `${row.sec > 0 ? Math.max(4, row.barPct) : 0}%`,
                      }}
                    />
                  </div>
                </div>
                <span className="font-mono text-xs font-semibold text-[var(--ink-heading)] tabular-nums sm:col-span-2 sm:text-right">
                  {formatDurationTr(row.sec)}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* 3 & 4. DOKÜMAN ÖZENİ ÖN-RAPORU & ÖZGÜNLÜK / SÜREÇ ŞEFFAFLIĞI */}
        <div className="py-10 border-t border-[var(--border-subtle)] grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12">
          <FormatOverviewCard formatOverview={computed.formatOverview} />
          <div className="lg:border-l lg:border-[var(--border-subtle)] lg:pl-12">
            <TelemetryTransparencyCard telemetry={submission.telemetry_summary} />
          </div>
        </div>

        {/* 5. BAŞVURU DURUMU VE SONRAKİ ADIMLAR */}
        <section
          aria-labelledby="next-steps-title"
          className="py-10 border-t border-[var(--border-subtle)]"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-3 mb-8">
            <div>
              <p className="nav-label-upper text-[var(--semantic-info)] mb-1.5">
                Durum: İnceleme Sırasına Alındı
              </p>
              <h2
                id="next-steps-title"
                className="font-serif text-2xl sm:text-[1.75rem] font-bold text-[var(--ink-heading)]"
              >
                Başvuru Durumu ve Sonraki Adımlar
              </h2>
              {computed.submittedLabel && (
                <p className="mt-1.5 text-xs text-[var(--ink-muted)]">
                  Gönderim zamanı: {computed.submittedLabel}
                </p>
              )}
            </div>
            <span className="font-mono text-xs text-[var(--ink-muted)] tabular-nums">
              {submission.id}
            </span>
          </div>

          {/* 5 Rubrik Kriteri — Letterboxd Editoryal Satırlar */}
          <div className="mb-8">
            <h3 className="nav-label-upper text-[var(--ink-muted)] mb-3">
              Manuel İncelemede Puanlanacak 5 Kriter
            </h3>
            <ol className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
              {RUBRIC_CRITERIA.map((item, idx) => (
                <li
                  key={item.title}
                  className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-12 sm:items-baseline sm:gap-6"
                >
                  <span className="font-mono text-xs font-semibold text-[var(--brand-tag)] tabular-nums sm:col-span-1">
                    0{idx + 1}
                  </span>
                  <h4 className="font-serif text-base font-bold text-[var(--ink-heading)] sm:col-span-4">
                    {item.title}
                  </h4>
                  <p className="text-sm leading-relaxed text-[var(--ink-body)] sm:col-span-7">
                    {item.desc}
                  </p>
                </li>
              ))}
            </ol>
          </div>

          {/* İletişim Kanalı Bilgilendirmesi */}
          <div className="mb-8 border-l-2 border-[var(--semantic-success)] pl-5 py-1">
            <p className="text-sm font-bold text-[var(--ink-heading)] mb-1">
              Sonuç Bildirimi &amp; İletişim
            </p>
            <p className="max-w-2xl text-sm leading-relaxed text-[var(--ink-body)]">
              Değerlendirme ekibimiz çevirilerini yukarıdaki 5 kriter üzerinden
              inceledikten sonra sonucu{' '}
              {profile.whatsapp_consent
                ? `WhatsApp iletişim kanalı${profile.whatsapp_contact ? ` (${profile.whatsapp_contact})` : ''} üzerinden`
                : 'başvuru sırasında paylaştığın iletişim kanalı üzerinden'}{' '}
              seninle paylaşacaktır.
            </p>
          </div>

          {/* Aksiyon Butonları */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-6 border-t border-[var(--border-subtle)]">
            <Button
              variant="secondary"
              leftIcon={
                copied ? (
                  <Check className="h-4 w-4 text-[var(--semantic-success)]" />
                ) : (
                  <Copy className="h-4 w-4" />
                )
              }
              onClick={handleCopyLink}
            >
              {copied ? 'Özet Linki Kopyalandı' : 'Özet Linkini Kopyala'}
            </Button>

            <Button
              variant="primary"
              rightIcon={<ArrowRight className="h-4 w-4" />}
              onClick={() => navigate('/')}
              className="rounded-[4px]"
            >
              Ana Sayfaya Dön
            </Button>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
