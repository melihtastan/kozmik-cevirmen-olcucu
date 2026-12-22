import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Eye,
  GitCompareArrows,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import {
  FormatDiagnosticsPanel,
  SanitizedRichText,
} from '@/components/admin/FormatDiagnosticsPanel';
import { ComicViewer } from '@/components/exam';
import { Badge, Button, Chip, SelectField } from '@/components/ui';
import {
  listAllQuestionRules,
  listAllQuestionsAdmin,
  listAllSubmissionsAdmin,
  loadSubmissionDetailsAdmin,
} from '@/lib/adminRepository';
import {
  computeWritingPaceWpm,
  formatDurationTr,
} from '@/lib/telemetryAggregator';
import type {
  ArchetypePrimary,
  ExpectedRulesDoc,
  QuestionDoc,
  SubmissionDoc,
  SubmissionStatus,
  SubmissionWithDetails,
} from '@/types/schema';

const MAX_COMPARE_COUNT = 3;

const RUBRIC_ROWS: Array<{
  key: keyof NonNullable<SubmissionWithDetails['review']>['rubric_scores'];
  label: string;
}> = [
  { key: 'meaning_accuracy', label: 'Anlam Doğruluğu' },
  { key: 'turkish_fluency', label: 'Türkçe Akıcılık' },
  { key: 'style_tone_fit', label: 'Üslup & Ton Uyumu' },
  { key: 'document_craft', label: 'Doküman & Biçimlendirme Özeni' },
  { key: 'continuity', label: 'Devamlılık' },
];

function archetypeTone(primary?: ArchetypePrimary) {
  if (primary === 'archivist') return 'archivist' as const;
  if (primary === 'balanced') return 'balanced' as const;
  if (primary === 'localizer') return 'localizer' as const;
  if (primary === 'hybrid') return 'hybrid' as const;
  return 'neutral' as const;
}

function statusMeta(status: SubmissionStatus): {
  label: string;
  tone: 'neutral' | 'info' | 'warning' | 'success' | 'danger';
} {
  switch (status) {
    case 'accepted':
      return { label: 'Kabul', tone: 'success' };
    case 'rejected':
      return { label: 'Red', tone: 'danger' };
    case 'reviewed':
      return { label: 'İncelendi', tone: 'info' };
    case 'pending':
      return { label: 'Bekliyor', tone: 'warning' };
    default:
      return { label: 'Taslak', tone: 'neutral' };
  }
}

function formatPercent(ratio: number | undefined): string {
  if (!ratio || !Number.isFinite(ratio)) return '%0';
  return `%${Math.round(ratio * 100)}`;
}

function candidateDisplayName(sub: SubmissionDoc): string {
  return sub.candidate_profile.nickname || sub.candidate_profile.full_name || sub.id;
}

function parseIdsParam(raw: string | null): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const list: string[] = [];
  for (const part of raw.split(',')) {
    const clean = part.trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      list.push(clean);
    }
    if (list.length >= MAX_COMPARE_COUNT) {
      break;
    }
  }
  return list;
}

export function AdminComparePage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [loadingBase, setLoadingBase] = useState(true);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [allSubmissions, setAllSubmissions] = useState<SubmissionDoc[]>([]);
  const [questions, setQuestions] = useState<QuestionDoc[]>([]);
  const [rulesMap, setRulesMap] = useState<Record<string, ExpectedRulesDoc>>({});
  const [detailsCache, setDetailsCache] = useState<Record<string, SubmissionWithDetails>>({});
  const [stageFilter, setStageFilter] = useState<'all' | 3 | 4>('all');
  const [pickerValue, setPickerValue] = useState('');

  const selectedIds = useMemo(
    () => parseIdsParam(searchParams.get('ids')),
    [searchParams],
  );

  // İlk yükleme: tüm başvurular, sorular ve kurallar
  useEffect(() => {
    let active = true;
    setLoadingBase(true);
    setError(null);

    Promise.all([
      listAllSubmissionsAdmin(),
      listAllQuestionsAdmin(),
      listAllQuestionRules(),
    ])
      .then(([subs, qs, rules]) => {
        if (!active) return;
        setAllSubmissions(subs);
        setQuestions(qs);
        setRulesMap(rules);
      })
      .catch((err) => {
        console.error('[AdminComparePage] İlk yükleme hatası:', err);
        if (active) {
          setError('Karşılaştırma verileri yüklenirken bir hata oluştu.');
        }
      })
      .finally(() => {
        if (active) {
          setLoadingBase(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  // Seçili adayların detaylarını ve review kayıtlarını yükle
  const selectedKey = selectedIds.join(',');
  useEffect(() => {
    if (selectedIds.length === 0) return;
    const missing = selectedIds.filter((id) => !detailsCache[id]);
    if (missing.length === 0) return;

    let active = true;
    setLoadingDetails(true);

    Promise.all(
      missing.map(async (id) => ({
        id,
        data: await loadSubmissionDetailsAdmin(id),
      })),
    )
      .then((results) => {
        if (!active) return;
        setDetailsCache((prev) => {
          const next = { ...prev };
          for (const item of results) {
            if (item.data) {
              next[item.id] = item.data;
            }
          }
          return next;
        });
      })
      .catch((err) => {
        console.error('[AdminComparePage] Aday detayı yükleme hatası:', err);
      })
      .finally(() => {
        if (active) {
          setLoadingDetails(false);
        }
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKey]);

  const updateSelectedIds = useCallback(
    (nextIds: string[]) => {
      const next = new URLSearchParams(searchParams);
      if (nextIds.length > 0) {
        next.set('ids', nextIds.slice(0, MAX_COMPARE_COUNT).join(','));
      } else {
        next.delete('ids');
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const handleAddCandidate = (id: string) => {
    if (!id || selectedIds.includes(id) || selectedIds.length >= MAX_COMPARE_COUNT) {
      return;
    }
    updateSelectedIds([...selectedIds, id]);
    setPickerValue('');
  };

  const handleRemoveCandidate = (id: string) => {
    updateSelectedIds(selectedIds.filter((item) => item !== id));
  };

  const availableOptions = useMemo(() => {
    const selectedSet = new Set(selectedIds);
    return allSubmissions
      .filter((s) => !selectedSet.has(s.id))
      .map((s) => ({
        value: s.id,
        label: [
          candidateDisplayName(s),
          s.archetype_result?.title_tr ?? null,
          s.assigned_tier ? `Tier ${s.assigned_tier}` : null,
        ]
          .filter(Boolean)
          .join(' — '),
      }));
  }, [allSubmissions, selectedIds]);

  const comparedItems = useMemo(
    () =>
      selectedIds
        .map((id) => detailsCache[id])
        .filter((item): item is SubmissionWithDetails => Boolean(item)),
    [selectedIds, detailsCache],
  );

  const richQuestions = useMemo(
    () =>
      questions
        .filter((q) => {
          if (q.stage !== 3 && q.stage !== 4) return false;
          if (stageFilter === 'all') return true;
          return q.stage === stageFilter;
        })
        .sort((a, b) => (a.stage !== b.stage ? a.stage - b.stage : a.order - b.order)),
    [questions, stageFilter],
  );

  const gridColsClass =
    comparedItems.length === 3
      ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
      : 'grid-cols-1 md:grid-cols-2';

  return (
    <AdminLayout
      activeNav="compare"
      title="Yan Yana Kıyaslama"
      subtitle="Aynı panel üzerindeki 2 veya 3 adayın çevirilerini, format teşhislerini ve rubrik puanlarını karşılaştırın."
      actions={
        <Link to="/admin">
          <Button variant="ghost" size="sm">
            Başvurulara Dön
          </Button>
        </Link>
      }
    >
      {loadingBase ? (
        <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 text-[var(--ink-muted)]">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--brand-tag)]" />
          <span className="text-sm">Başvuru listesi yükleniyor...</span>
        </div>
      ) : error ? (
        <div className="border-y border-[var(--semantic-error)]/35 py-10 text-center">
          <AlertTriangle className="mx-auto mb-3 h-7 w-7 text-[var(--semantic-error)]" />
          <p className="m-0 text-sm text-[var(--ink-body)]">{error}</p>
        </div>
      ) : allSubmissions.length < 2 ? (
        <div className="border-y border-[var(--border-subtle)] py-14 text-center">
          <Users className="mx-auto mb-3 h-8 w-8 text-[var(--ink-subtle)]" />
          <h2 className="m-0 mb-1.5 text-xl text-[var(--ink-heading)]">
            Kıyaslama İçin En Az 2 Başvuru Gerekli
          </h2>
          <p className="m-0 mb-5 text-sm text-[var(--ink-muted)]">
            Şu anda sistemde {allSubmissions.length} başvuru bulunuyor. Yeni adaylar
            sınavı tamamladığında buradan yan yana inceleyebilirsiniz.
          </p>
          <Link to="/admin">
            <Button variant="secondary" size="sm">
              Başvuru Listesine Dön
            </Button>
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {/* ================================================================
           * ADAY SEÇİCİ ŞERİDİ (2 veya 3 Aday)
           * ================================================================ */}
          <section
            aria-label="Karşılaştırılacak adayları seçin"
            className="border-y border-[var(--border-subtle)] py-5"
          >
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span className="nav-label-upper text-[var(--ink-muted)]">
                    Seçili Adaylar
                  </span>
                  <span className="font-mono text-xs text-[var(--ink-subtle)] tabular-nums">
                    {selectedIds.length} / {MAX_COMPARE_COUNT}
                  </span>
                </div>

                {selectedIds.length === 0 ? (
                  <p className="m-0 text-xs text-[var(--ink-subtle)]">
                    Henüz aday seçilmedi. Sağdaki listeden 2 veya 3 aday ekleyin.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {selectedIds.map((id) => {
                      const sub = allSubmissions.find((s) => s.id === id);
                      const label = sub ? candidateDisplayName(sub) : id;
                      const tier =
                        detailsCache[id]?.review?.assigned_tier ?? sub?.assigned_tier;
                      return (
                        <span
                          key={id}
                          className="inline-flex items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--brand-tag)] bg-[var(--bg-panel-tint)] px-3.5 py-1.5 text-sm font-medium text-[var(--ink-heading)]"
                        >
                          <span>{label}</span>
                          {tier && (
                            <span className="font-mono text-[11px] text-[var(--brand-tag)]">
                              T{tier}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveCandidate(id)}
                            aria-label={`${label} adayını kıyaslamadan çıkar`}
                            className="cursor-pointer rounded-full p-0.5 text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-white"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex w-full items-center gap-2 lg:w-auto lg:min-w-[340px]">
                <SelectField
                  aria-label="Kıyaslamaya aday ekle"
                  value={pickerValue}
                  placeholder={
                    selectedIds.length >= MAX_COMPARE_COUNT
                      ? 'En fazla 3 aday seçilebilir'
                      : '+ Kıyaslamaya aday ekle...'
                  }
                  options={availableOptions}
                  disabled={
                    selectedIds.length >= MAX_COMPARE_COUNT ||
                    availableOptions.length === 0
                  }
                  onChange={(e) => handleAddCandidate(e.target.value)}
                  className="h-10 text-sm"
                />
                {selectedIds.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => updateSelectedIds([])}
                    className="h-10 shrink-0"
                  >
                    Temizle
                  </Button>
                )}
              </div>
            </div>
          </section>

          {/* Yetersiz seçim durumu */}
          {selectedIds.length < 2 ? (
            <div className="py-10 text-center">
              <GitCompareArrows className="mx-auto mb-3 h-7 w-7 text-[var(--ink-subtle)]" />
              <p className="m-0 text-sm font-medium text-[var(--ink-strong)]">
                Kıyaslama tablosunu ve panel karşılaştırmasını görmek için en az 2 aday seçin.
              </p>
              <p className="m-0 mt-1 text-xs text-[var(--ink-muted)]">
                Hızlı seçim için yukarıdaki açılır menüden {2 - selectedIds.length} aday daha ekleyebilirsiniz.
              </p>
            </div>
          ) : loadingDetails && comparedItems.length < 2 ? (
            <div className="flex min-h-[200px] items-center justify-center gap-2 text-sm text-[var(--ink-muted)]">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--brand-tag)]" />
              <span>Seçilen adayların yanıtları yükleniyor...</span>
            </div>
          ) : comparedItems.length < 2 ? (
            <div className="border-y border-[var(--semantic-warning)]/35 py-8 text-center text-sm text-[var(--ink-body)]">
              Seçili başvuru kimliklerinden bazıları bulunamadı. Lütfen listeden geçerli en az 2 aday seçin.
            </div>
          ) : (
            <>
              {/* ============================================================
               * ÖZET KARŞILAŞTIRMA TABLOSU
               * ============================================================ */}
              <section aria-label="Özet karşılaştırma tablosu">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="m-0 text-xl text-[var(--ink-heading)]">
                    Özet Karşılaştırma
                  </h2>
                  {loadingDetails && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Güncelleniyor
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto border-y border-[var(--border-subtle)]">
                  <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border-strong)] bg-[var(--bg-surface)]">
                        <th className="w-52 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--ink-subtle)]">
                          Kriter
                        </th>
                        {comparedItems.map(({ submission }) => (
                          <th
                            key={submission.id}
                            className="border-l border-[var(--border-subtle)] px-4 py-3 align-top"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-serif text-base font-bold text-[var(--ink-heading)]">
                                  {candidateDisplayName(submission)}
                                </div>
                                {submission.candidate_profile.full_name &&
                                  submission.candidate_profile.nickname && (
                                    <div className="text-xs font-normal text-[var(--ink-muted)]">
                                      {submission.candidate_profile.full_name}
                                    </div>
                                  )}
                              </div>
                              <Link
                                to={`/admin/submissions/${encodeURIComponent(submission.id)}`}
                                className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--link-rest)] hover:text-[var(--link-hover)]"
                              >
                                Detay
                                <ArrowRight className="h-3 w-3" />
                              </Link>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {/* Arketip */}
                      <tr>
                        <th className="px-4 py-3 text-xs font-medium text-[var(--ink-muted)]">
                          Çeviri Arketipi
                        </th>
                        {comparedItems.map(({ submission }) => {
                          const arch = submission.archetype_result;
                          return (
                            <td
                              key={submission.id}
                              className="border-l border-[var(--border-subtle)] px-4 py-3"
                            >
                              {arch ? (
                                <div className="flex flex-col gap-1">
                                  <Badge tone={archetypeTone(arch.primary)} size="sm" className="w-fit">
                                    {arch.title_tr}
                                  </Badge>
                                  <span className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                                    A:%{arch.percentages.archivist} · D:%
                                    {arch.percentages.balanced} · L:%
                                    {arch.percentages.localizer}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-xs text-[var(--ink-subtle)]">—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>

                      {/* Atanan Tier */}
                      <tr>
                        <th className="px-4 py-3 text-xs font-medium text-[var(--ink-muted)]">
                          Atanan Dil Seviyesi
                        </th>
                        {comparedItems.map(({ submission, review }) => {
                          const tier = review?.assigned_tier ?? submission.assigned_tier;
                          return (
                            <td
                              key={submission.id}
                              className="border-l border-[var(--border-subtle)] px-4 py-3 font-mono font-bold text-[var(--ink-heading)] tabular-nums"
                            >
                              {tier ? `Tier ${tier}` : (
                                <span className="font-sans text-xs font-normal text-[var(--ink-subtle)]">
                                  Atanmadı
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>

                      {/* Doküman Özeni Skoru */}
                      <tr>
                        <th className="px-4 py-3 text-xs font-medium text-[var(--ink-muted)]">
                          Doküman Özeni Skoru
                        </th>
                        {comparedItems.map(({ submission, review }) => {
                          const score =
                            review?.document_craft_score ?? submission.document_craft_score;
                          return (
                            <td
                              key={submission.id}
                              className="border-l border-[var(--border-subtle)] px-4 py-3 font-mono text-sm font-semibold text-[var(--ink-heading)] tabular-nums"
                            >
                              {typeof score === 'number' ? `${score} / 5` : '—'}
                            </td>
                          );
                        })}
                      </tr>

                      {/* Toplam Süre & WPM */}
                      <tr>
                        <th className="px-4 py-3 text-xs font-medium text-[var(--ink-muted)]">
                          Toplam Süre / Tempo
                        </th>
                        {comparedItems.map(({ submission, answers }) => {
                          const dur =
                            (submission.telemetry_summary?.stage_durations_sec?.stage3 ?? 0) +
                            (submission.telemetry_summary?.stage_durations_sec?.stage4 ?? 0);
                          const wpm = computeWritingPaceWpm(answers, dur);
                          return (
                            <td
                              key={submission.id}
                              className="border-l border-[var(--border-subtle)] px-4 py-3 font-mono text-xs text-[var(--ink-strong)] tabular-nums"
                            >
                              <strong className="text-[var(--ink-heading)]">
                                {formatDurationTr(submission.total_duration_sec)}
                              </strong>
                              {wpm > 0 && (
                                <span className="ml-2 text-[var(--ink-muted)]">
                                  (~{wpm} k/dk)
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>

                      {/* Paste / Blur Telemetrisi */}
                      <tr>
                        <th className="px-4 py-3 text-xs font-medium text-[var(--ink-muted)]">
                          Paste / Odak Kaybı
                        </th>
                        {comparedItems.map(({ submission }) => {
                          const tel = submission.telemetry_summary;
                          return (
                            <td
                              key={submission.id}
                              className="border-l border-[var(--border-subtle)] px-4 py-3"
                            >
                              <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
                                <Badge
                                  tone={tel?.suspicion_flag ? 'warning' : 'success'}
                                  size="sm"
                                  icon={
                                    tel?.suspicion_flag ? (
                                      <ShieldAlert className="h-3 w-3" />
                                    ) : (
                                      <ShieldCheck className="h-3 w-3" />
                                    )
                                  }
                                >
                                  {tel?.total_paste_events ?? 0} paste ({formatPercent(tel?.max_pasted_char_ratio)})
                                </Badge>
                                <span className="text-[var(--ink-muted)]">
                                  {tel?.total_tab_blurs ?? 0} blur
                                </span>
                              </div>
                            </td>
                          );
                        })}
                      </tr>

                      {/* 5 Rubrik Kriteri */}
                      {RUBRIC_ROWS.map((row) => (
                        <tr key={row.key} className="bg-[var(--bg-surface)]/35">
                          <th className="px-4 py-2.5 text-xs font-medium text-[var(--ink-body)]">
                            {row.label}
                          </th>
                          {comparedItems.map(({ submission, review }) => {
                            const val = review?.rubric_scores?.[row.key];
                            return (
                              <td
                                key={submission.id}
                                className="border-l border-[var(--border-subtle)] px-4 py-2.5 font-mono text-xs font-semibold tabular-nums"
                              >
                                {typeof val === 'number' ? (
                                  <span className="text-[var(--ink-heading)]">
                                    {val}{' '}
                                    <span className="text-[var(--ink-subtle)]">/ 5</span>
                                  </span>
                                ) : (
                                  <span className="text-[var(--ink-subtle)]">—</span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}

                      {/* Rubrik Ortalama */}
                      <tr className="bg-[var(--bg-surface)]">
                        <th className="px-4 py-3 text-xs font-semibold text-[var(--ink-heading)]">
                          Rubrik Ortalaması
                        </th>
                        {comparedItems.map(({ submission, review }) => {
                          const avg = review?.rubric_scores
                            ? (
                                Object.values(review.rubric_scores).reduce(
                                  (a, b) => a + b,
                                  0,
                                ) / 5
                              ).toFixed(1)
                            : null;
                          return (
                            <td
                              key={submission.id}
                              className="border-l border-[var(--border-subtle)] px-4 py-3 font-serif text-lg font-bold text-[var(--ink-heading)] tabular-nums"
                            >
                              {avg ? `${avg} / 5` : '—'}
                            </td>
                          );
                        })}
                      </tr>

                      {/* Başvuru Durumu */}
                      <tr>
                        <th className="px-4 py-3 text-xs font-medium text-[var(--ink-muted)]">
                          Durum &amp; Etiketler
                        </th>
                        {comparedItems.map(({ submission, review }) => {
                          const st = statusMeta(submission.status);
                          return (
                            <td
                              key={submission.id}
                              className="border-l border-[var(--border-subtle)] px-4 py-3"
                            >
                              <div className="flex flex-wrap gap-1.5">
                                <Badge tone={st.tone} size="sm" dot>
                                  {st.label}
                                </Badge>
                                {(review?.tags ?? []).slice(0, 3).map((tag) => (
                                  <Badge
                                    key={tag}
                                    tone="neutral"
                                    size="sm"
                                    className="normal-case tracking-normal"
                                  >
                                    {tag}
                                  </Badge>
                                ))}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              {/* ============================================================
               * PANEL BAZLI YAN YANA KIYASLAMA
               * ============================================================ */}
              <section aria-label="Panel bazlı yan yana kıyaslama" className="flex flex-col gap-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="m-0 text-xl text-[var(--ink-heading)]">
                    Panel Bazlı Yan Yana Kıyaslama
                  </h2>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { value: 'all', label: 'Tümü' },
                        { value: 3, label: 'Bölüm 3' },
                        { value: 4, label: 'Bölüm 4' },
                      ] as const
                    ).map((item) => (
                      <Chip
                        key={String(item.value)}
                        mode="toggle"
                        showCheck={false}
                        selected={stageFilter === item.value}
                        onToggle={() => setStageFilter(item.value)}
                        className="!px-3.5 !py-1.5 !text-xs"
                      >
                        {item.label}
                      </Chip>
                    ))}
                  </div>
                </div>

                {richQuestions.length === 0 ? (
                  <div className="border-y border-[var(--border-subtle)] py-10 text-center text-sm text-[var(--ink-muted)]">
                    Bu filtreye uyan soru bulunamadı.
                  </div>
                ) : (
                  <div className="flex flex-col divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                    {richQuestions.map((question) => {
                      const rules = rulesMap[question.id];
                      return (
                        <article key={question.id} className="flex flex-col gap-4 py-7">
                          {/* Soru Başlığı + Panel Görseli */}
                          <div className="flex flex-col gap-3">
                            <div>
                              <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                                <Badge tone="neutral" size="sm">
                                  Bölüm {question.stage}
                                </Badge>
                                {question.tier && (
                                  <Badge tone="brand" size="sm">
                                    Tier {question.tier}
                                  </Badge>
                                )}
                              </div>
                              <h3 className="m-0 text-lg font-semibold text-[var(--ink-heading)]">
                                {question.title}
                              </h3>
                              {question.prompt_note && (
                                <p className="m-0 mt-0.5 text-xs text-[var(--ink-muted)]">
                                  {question.prompt_note}
                                </p>
                              )}
                            </div>

                            {question.image_urls.length > 0 && (
                              <div className="max-w-2xl">
                                <ComicViewer
                                  imageUrls={question.image_urls}
                                  title={question.title}
                                  compact
                                />
                              </div>
                            )}
                          </div>

                          {/* Yan yana aday sütunları */}
                          <div className={`grid gap-4 ${gridColsClass}`}>
                            {comparedItems.map(({ submission, answers, review }) => {
                              const answer = answers[question.id];
                              const tier =
                                review?.assigned_tier ?? submission.assigned_tier;
                              const highPaste =
                                (answer?.pasted_char_ratio ?? 0) >= 0.45;
                              const minorPaste =
                                !highPaste &&
                                (answer?.pasted_char_ratio ?? 0) >= 0.15;

                              return (
                                <div
                                  key={submission.id}
                                  className="flex min-w-0 flex-col gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
                                >
                                  <div className="flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                                    <div className="min-w-0">
                                      <div className="truncate font-serif text-sm font-bold text-[var(--ink-heading)]">
                                        {candidateDisplayName(submission)}
                                      </div>
                                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--ink-muted)]">
                                        {submission.archetype_result && (
                                          <span>
                                            {submission.archetype_result.title_tr}
                                          </span>
                                        )}
                                        {tier && (
                                          <span className="font-mono text-[var(--brand-tag)]">
                                            · T{tier}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <Link
                                      to={`/admin/submissions/${encodeURIComponent(submission.id)}`}
                                      className="shrink-0 text-[11px] font-medium text-[var(--link-rest)] hover:text-[var(--link-hover)]"
                                    >
                                      İncele →
                                    </Link>
                                  </div>

                                  {/* Temizlenmiş Yanıt */}
                                  <div className="min-h-[88px] flex-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-well)] px-3.5 py-2.5">
                                    <SanitizedRichText
                                      html={answer?.rich_text_html}
                                      compact
                                    />
                                  </div>

                                  {/* Telemetri mini satır */}
                                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                                    <span className="inline-flex items-center gap-1">
                                      <Clock className="h-3 w-3 text-[var(--ink-subtle)]" />
                                      {formatDurationTr(answer?.duration_sec ?? 0)}
                                    </span>
                                    <span
                                      className={
                                        highPaste
                                          ? 'text-[var(--semantic-error)]'
                                          : minorPaste
                                            ? 'text-[var(--semantic-warning)]'
                                            : ''
                                      }
                                    >
                                      Paste: {answer?.paste_events_count ?? 0} (
                                      {formatPercent(answer?.pasted_char_ratio)})
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                      <Eye className="h-3 w-3 text-[var(--ink-subtle)]" />
                                      {answer?.tab_blur_count ?? 0}
                                    </span>
                                  </div>

                                  {/* Compact Format Denetçisi */}
                                  <FormatDiagnosticsPanel
                                    answer={answer}
                                    rules={rules}
                                    compact
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}
    </AdminLayout>
  );
}

export default AdminComparePage;
