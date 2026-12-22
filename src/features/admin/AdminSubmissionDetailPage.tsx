import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Eye,
  FileWarning,
  GitCompareArrows,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import {
  FormatDiagnosticsPanel,
  SanitizedRichText,
} from '@/components/admin/FormatDiagnosticsPanel';
import { ComicViewer } from '@/components/exam';
import {
  Badge,
  Button,
  Chip,
  TextArea,
  TextInput,
} from '@/components/ui';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import {
  listAllQuestionRules,
  listAllQuestionsAdmin,
  loadSubmissionDetailsAdmin,
  saveReviewAndSubmissionStatus,
} from '@/lib/adminRepository';
import { exportSubmissionToDocx } from '@/lib/docxExporter';
import {
  computeWritingPaceWpm,
  formatDurationTr,
} from '@/lib/telemetryAggregator';
import type {
  ArchetypePrimary,
  ExpectedRulesDoc,
  QuestionDoc,
  ReviewDoc,
  SubmissionStatus,
  SubmissionWithDetails,
} from '@/types/schema';

type ScoreValue = 1 | 2 | 3 | 4 | 5;
type TierValue = 1 | 2 | 3 | 4;
type RubricKey = keyof ReviewDoc['rubric_scores'];

const RUBRIC_ITEMS: Array<{ key: RubricKey; label: string; hint: string }> = [
  {
    key: 'meaning_accuracy',
    label: 'Anlam Doğruluğu',
    hint: 'Kaynak metin ve görsel bağlamın eksiksiz aktarımı.',
  },
  {
    key: 'turkish_fluency',
    label: 'Türkçe Akıcılık',
    hint: 'Doğal ritim, dil bilgisi ve çeviri kokmayan ifade.',
  },
  {
    key: 'style_tone_fit',
    label: 'Üslup & Ton Uyumu',
    hint: 'Karakter sesi, mizah ve atmosfer sadakati.',
  },
  {
    key: 'document_craft',
    label: 'Doküman & Biçimlendirme Özeni',
    hint: 'Vurgu, renk, etiket ve balon sırası disiplini.',
  },
  {
    key: 'continuity',
    label: 'Devamlılık',
    hint: 'Ardışık panellerde hitap ve terim tutarlılığı.',
  },
];

const EDUCATION_LABELS: Record<string, string> = {
  none: 'İlgili bölüm değil / Kendi çabamla öğrendim',
  high_school: 'Lise / Üniversite öncesi',
  translation_student: 'Çeviribilim / Mütercim Tercümanlık (Öğrenci)',
  translation_grad: 'Çeviribilim / Mütercim Tercümanlık (Mezun)',
  literature_student: 'İngiliz / Amerikan Dili ve Edebiyatı (Öğrenci)',
  literature_grad: 'İngiliz / Amerikan Dili ve Edebiyatı (Mezun)',
  other_lang: 'Diğer Dil / Edebiyat Bölümü',
};

function formatEducationLabel(value: string | undefined): string {
  if (!value) return '—';
  return EDUCATION_LABELS[value] ?? value;
}

const STATUS_OPTIONS: Array<{ value: SubmissionStatus; label: string }> = [
  { value: 'pending', label: 'Bekliyor' },
  { value: 'reviewed', label: 'İncelendi' },
  { value: 'accepted', label: 'Kabul' },
  { value: 'rejected', label: 'Red' },
];

const PRESET_TAGS = [
  'Hızlı',
  'Komedi Güçlü',
  'Lore Güçlü',
  'Redaksiyon Güçlü',
  'Editöre Uygun',
  'Dikkat Eksikliği',
];

const TIER_OPTIONS: Array<{ value: TierValue; label: string; desc: string }> = [
  { value: 1, label: 'Tier 1', desc: 'Temel' },
  { value: 2, label: 'Tier 2', desc: 'Orta' },
  { value: 3, label: 'Tier 3', desc: 'İleri' },
  { value: 4, label: 'Tier 4', desc: 'Uzman' },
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

function questionTypeLabel(type: QuestionDoc['type']): string {
  switch (type) {
    case 'archetype_mcq':
      return 'Arketip Sorusu';
    case 'rich_translation':
      return 'Zengin Çeviri';
    case 'continuity':
      return 'Devamlılık';
    case 'redaction':
      return 'Redaksiyon';
  }
}

function formatDateTr(value: string | number | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatPercent(ratio: number | undefined): string {
  if (!ratio || !Number.isFinite(ratio)) return '%0';
  return `%${Math.round(ratio * 100)}`;
}

function clampScore(value: number | undefined): ScoreValue {
  if (value === 1 || value === 2 || value === 3 || value === 4 || value === 5) {
    return value;
  }
  return 3;
}

function clampTier(value: number | undefined): TierValue {
  if (value === 1 || value === 2 || value === 3 || value === 4) {
    return value;
  }
  return 2;
}

export function AdminSubmissionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { admin } = useAdminAuth();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [details, setDetails] = useState<SubmissionWithDetails | null>(null);
  const [questions, setQuestions] = useState<QuestionDoc[]>([]);
  const [rulesMap, setRulesMap] = useState<Record<string, ExpectedRulesDoc>>({});

  // Değerlendirme formu state'i
  const [rubricScores, setRubricScores] = useState<ReviewDoc['rubric_scores']>({
    meaning_accuracy: 3,
    turkish_fluency: 3,
    style_tone_fit: 3,
    document_craft: 3,
    continuity: 3,
  });
  const [assignedTier, setAssignedTier] = useState<TierValue>(2);
  const [documentCraftScore, setDocumentCraftScore] = useState<number>(3);
  const [craftManuallySet, setCraftManuallySet] = useState(false);
  const [status, setStatus] = useState<SubmissionStatus>('reviewed');
  const [tags, setTags] = useState<string[]>([]);
  const [customTagInput, setCustomTagInput] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [questionNotes, setQuestionNotes] = useState<Record<string, string>>({});

  const [stage2Expanded, setStage2Expanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [docxError, setDocxError] = useState<string | null>(null);

  const loadAll = useCallback(async (submissionId: string) => {
    setLoading(true);
    setLoadError(null);
    setSaveMessage(null);
    setDocxError(null);

    try {
      const [subDetails, allQuestions, allRules] = await Promise.all([
        loadSubmissionDetailsAdmin(submissionId),
        listAllQuestionsAdmin(),
        listAllQuestionRules(),
      ]);

      setDetails(subDetails);
      setQuestions(allQuestions);
      setRulesMap(allRules);

      if (subDetails) {
        const rev = subDetails.review;
        const sub = subDetails.submission;
        const initialRubric: ReviewDoc['rubric_scores'] = rev?.rubric_scores
          ? {
              meaning_accuracy: clampScore(rev.rubric_scores.meaning_accuracy),
              turkish_fluency: clampScore(rev.rubric_scores.turkish_fluency),
              style_tone_fit: clampScore(rev.rubric_scores.style_tone_fit),
              document_craft: clampScore(rev.rubric_scores.document_craft),
              continuity: clampScore(rev.rubric_scores.continuity),
            }
          : {
              meaning_accuracy: 3,
              turkish_fluency: 3,
              style_tone_fit: 3,
              document_craft: 3,
              continuity: 3,
            };

        setRubricScores(initialRubric);
        setAssignedTier(clampTier(rev?.assigned_tier ?? sub.assigned_tier));

        if (typeof rev?.document_craft_score === 'number') {
          setDocumentCraftScore(rev.document_craft_score);
          setCraftManuallySet(rev.document_craft_score !== initialRubric.document_craft);
        } else if (typeof sub.document_craft_score === 'number') {
          setDocumentCraftScore(sub.document_craft_score);
          setCraftManuallySet(true);
        } else {
          setDocumentCraftScore(initialRubric.document_craft);
          setCraftManuallySet(false);
        }

        setStatus(
          sub.status === 'draft' ? 'pending' : sub.status,
        );
        setTags(rev?.tags ?? []);
        setInternalNotes(rev?.internal_notes ?? '');
        setQuestionNotes(rev?.question_notes ?? {});
      }
    } catch (error) {
      console.error('[AdminSubmissionDetailPage] Veri yükleme hatası:', error);
      setLoadError('Başvuru detayları yüklenirken bir hata oluştu.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      setDetails(null);
      return;
    }
    void loadAll(id);
  }, [id, loadAll]);

  const stage2Questions = useMemo(
    () =>
      questions
        .filter((q) => q.stage === 2)
        .sort((a, b) => a.order - b.order),
    [questions],
  );

  const richQuestions = useMemo(
    () =>
      questions
        .filter((q) => q.stage === 3 || q.stage === 4)
        .sort((a, b) => (a.stage !== b.stage ? a.stage - b.stage : a.order - b.order)),
    [questions],
  );

  // Eğer CMS'de henüz soru yoksa bile adayın yanıtladığı soru ID'lerini kaybolmadan listele
  const orphanAnswerIds = useMemo(() => {
    if (!details) return [];
    const known = new Set(questions.map((q) => q.id));
    return Object.keys(details.answers).filter(
      (qId) => !known.has(qId) && details.answers[qId]?.type !== 'archetype_mcq',
    );
  }, [details, questions]);

  const rubricAverage = useMemo(() => {
    const vals = Object.values(rubricScores);
    const sum = vals.reduce((acc, v) => acc + v, 0);
    return (sum / vals.length).toFixed(1);
  }, [rubricScores]);

  const writingWpm = useMemo(() => {
    if (!details) return 0;
    const dur =
      (details.submission.telemetry_summary?.stage_durations_sec?.stage3 ?? 0) +
      (details.submission.telemetry_summary?.stage_durations_sec?.stage4 ?? 0);
    return computeWritingPaceWpm(details.answers, dur);
  }, [details]);

  const handleScoreChange = (key: RubricKey, score: ScoreValue) => {
    setRubricScores((prev) => ({ ...prev, [key]: score }));
    if (key === 'document_craft' && !craftManuallySet) {
      setDocumentCraftScore(score);
    }
    setSaveMessage(null);
  };

  const handleToggleTag = (tag: string) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
    setSaveMessage(null);
  };

  const handleAddCustomTag = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = customTagInput.trim();
    if (!cleaned) return;
    if (!tags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setTags((prev) => [...prev, cleaned]);
    }
    setCustomTagInput('');
    setSaveMessage(null);
  };

  const handleQuestionNoteChange = (questionId: string, value: string) => {
    setQuestionNotes((prev) => ({
      ...prev,
      [questionId]: value,
    }));
    setSaveMessage(null);
  };

  const handleSaveReview = async () => {
    if (!id || !details) return;
    setSaving(true);
    setSaveMessage(null);

    const cleanedQuestionNotes: Record<string, string> = {};
    for (const [qId, note] of Object.entries(questionNotes)) {
      const trimmed = note.trim();
      if (trimmed) {
        cleanedQuestionNotes[qId] = trimmed;
      }
    }

    const reviewPayload: ReviewDoc = {
      submission_id: id,
      reviewer_uid: admin?.uid ?? 'admin',
      reviewer_name: admin?.displayName ?? admin?.email ?? 'Yönetici',
      rubric_scores: rubricScores,
      question_notes:
        Object.keys(cleanedQuestionNotes).length > 0
          ? cleanedQuestionNotes
          : undefined,
      assigned_tier: assignedTier,
      document_craft_score: Number(
        Math.max(1, Math.min(5, documentCraftScore)).toFixed(1),
      ),
      tags,
      internal_notes: internalNotes.trim(),
      updated_at: new Date().toISOString(),
    };

    try {
      await saveReviewAndSubmissionStatus({
        submissionId: id,
        review: reviewPayload,
        status,
      });

      setDetails((prev) =>
        prev
          ? {
              ...prev,
              review: reviewPayload,
              submission: {
                ...prev.submission,
                status,
                assigned_tier: assignedTier,
                document_craft_score: reviewPayload.document_craft_score,
                updated_at: reviewPayload.updated_at,
              },
            }
          : prev,
      );

      setSaveMessage({
        type: 'success',
        text: 'Değerlendirme ve başvuru durumu kaydedildi.',
      });
    } catch (error) {
      console.error('[AdminSubmissionDetailPage] Kayıt hatası:', error);
      setSaveMessage({
        type: 'error',
        text: 'Değerlendirme kaydedilemedi. Bağlantınızı kontrol edip tekrar deneyin.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExportDocx = async () => {
    if (!details) return;
    setExportingDocx(true);
    setDocxError(null);
    try {
      await exportSubmissionToDocx({
        submission: details.submission,
        answers: details.answers,
        questions,
        review: {
          submission_id: details.submission.id,
          reviewer_uid: admin?.uid ?? 'admin',
          reviewer_name: admin?.displayName ?? 'Yönetici',
          rubric_scores: rubricScores,
          question_notes: questionNotes,
          assigned_tier: assignedTier,
          document_craft_score: documentCraftScore,
          tags,
          internal_notes: internalNotes,
          updated_at: new Date().toISOString(),
        },
      });
    } catch (error) {
      console.error('[AdminSubmissionDetailPage] DOCX export hatası:', error);
      setDocxError('.docx dosyası oluşturulurken bir hata meydana geldi.');
    } finally {
      setExportingDocx(false);
    }
  };

  const submission = details?.submission;
  const profile = submission?.candidate_profile;
  const archetype = submission?.archetype_result;
  const formatOverview = submission?.format_overview;
  const telemetry = submission?.telemetry_summary;
  const currentStatusMeta = statusMeta(submission?.status ?? 'pending');

  const pageTitle = profile
    ? profile.nickname || profile.full_name || 'Aday İnceleme'
    : 'Başvuru İnceleme';

  const pageSubtitle = profile
    ? [
        profile.full_name && profile.nickname ? profile.full_name : null,
        submission?.invite_code ? `Davet: ${submission.invite_code}` : null,
        submission?.submitted_at
          ? `Gönderim: ${formatDateTr(submission.submitted_at)}`
          : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : undefined;

  const headerActions = (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="ghost"
        size="sm"
        leftIcon={<ArrowLeft className="h-4 w-4" />}
        onClick={() => navigate('/admin')}
      >
        Başvurulara Dön
      </Button>
      {submission && (
        <>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<GitCompareArrows className="h-4 w-4" />}
            onClick={() =>
              navigate(`/admin/compare?ids=${encodeURIComponent(submission.id)}`)
            }
          >
            Kıyaslamaya Ekle
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={exportingDocx}
            leftIcon={<Download className="h-4 w-4" />}
            onClick={() => void handleExportDocx()}
          >
            Çeviriyi .docx İndir
          </Button>
        </>
      )}
    </div>
  );

  return (
    <AdminLayout
      activeNav="dashboard"
      title={pageTitle}
      subtitle={pageSubtitle}
      actions={headerActions}
    >
      {loading ? (
        <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 text-[var(--ink-muted)]">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--brand-tag)]" />
          <span className="text-sm">Başvuru ve format verileri yükleniyor...</span>
        </div>
      ) : loadError ? (
        <div className="border-y border-[var(--semantic-error)]/35 py-10 text-center">
          <AlertTriangle className="mx-auto mb-3 h-7 w-7 text-[var(--semantic-error)]" />
          <h2 className="m-0 mb-1.5 text-xl text-[var(--ink-heading)]">
            Yükleme Hatası
          </h2>
          <p className="m-0 mb-5 text-sm text-[var(--ink-body)]">{loadError}</p>
          <div className="flex justify-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<RotateCcw className="h-4 w-4" />}
              onClick={() => id && void loadAll(id)}
            >
              Tekrar Dene
            </Button>
            <Button variant="ghost" size="sm" onClick={() => navigate('/admin')}>
              Başvurulara Dön
            </Button>
          </div>
        </div>
      ) : !details || !submission || !profile ? (
        <div className="border-y border-[var(--border-subtle)] py-12 text-center">
          <FileWarning className="mx-auto mb-3 h-7 w-7 text-[var(--ink-subtle)]" />
          <h2 className="m-0 mb-1.5 text-xl text-[var(--ink-heading)]">
            Başvuru Bulunamadı
          </h2>
          <p className="m-0 mb-5 text-sm text-[var(--ink-body)]">
            İstenen başvuru kaydı silinmiş olabilir veya bu oturumda erişilebilir değil.
          </p>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<ArrowLeft className="h-4 w-4" />}
            onClick={() => navigate('/admin')}
          >
            Başvurulara Dön
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {docxError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--semantic-error)]/35 bg-[var(--semantic-error-bg)] px-4 py-2.5 text-sm text-[var(--semantic-error)]"
            >
              <span>{docxError}</span>
              <button
                type="button"
                onClick={() => setDocxError(null)}
                className="cursor-pointer p-1 text-current hover:opacity-80"
                aria-label="Hata mesajını kapat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Şüphe Bayrağı Uyarısı */}
          {telemetry?.suspicion_flag && (
            <div className="flex flex-wrap items-start gap-3 rounded-[var(--radius-control)] border border-[var(--semantic-warning)]/40 bg-[var(--semantic-warning-bg)] px-4 py-3 text-sm text-[var(--ink-heading)]">
              <ShieldAlert
                className="mt-0.5 h-5 w-5 shrink-0 text-[var(--semantic-warning)]"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <strong className="font-semibold text-[var(--semantic-warning)]">
                  Telemetri İnceleme Uyarısı:
                </strong>{' '}
                Yüksek yapıştırma oranı ({formatPercent(telemetry.max_pasted_char_ratio)}
                , {telemetry.total_paste_events} yapıştırma) veya yoğun sekme değişimi (
                {telemetry.total_tab_blurs} odak kaybı) tespit edildi. Bu otomatik bir ret
                sebebi değildir; yanıtları bağlamında değerlendirin.
              </div>
            </div>
          )}

          {/* ================================================================
           * İKİ EKSENLİ ÇEVİRMEN KİMLİK KARTI (PRD Bölüm 5 — Editoryal Hairline)
           * ================================================================ */}
          <section
            aria-label="İki eksenli çevirmen kimlik kartı"
            className="border-y border-[var(--border-subtle)] py-6"
          >
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="nav-label-upper text-[var(--ink-muted)]">
                  İki Eksenli Çevirmen Kimliği
                </span>
                <Badge tone={currentStatusMeta.tone} dot>
                  {currentStatusMeta.label}
                </Badge>
                {details.review && (
                  <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                    Son inceleme: {formatDateTr(details.review.updated_at)} (
                    {details.review.reviewer_name})
                  </span>
                )}
              </div>
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((tag) => (
                    <Badge
                      key={tag}
                      tone="brand"
                      size="sm"
                      className="normal-case tracking-normal"
                    >
                      {tag}
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            {/* 3 Dengeli Editoryal Sütun (dikey hairline ayırıcılı) */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:gap-0 lg:divide-x lg:divide-[var(--border-subtle)]">
              {/* Eksen 1: Dil & Üslup */}
              <div className="flex flex-col gap-3 lg:pr-6">
                <span className="nav-label-upper text-[var(--ink-subtle)]">
                  Eksen 1 · Dil &amp; Üslup
                </span>
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="font-serif text-2xl font-bold text-[var(--ink-heading)] tabular-nums">
                    {details.review || submission.assigned_tier
                      ? `Tier ${details.review?.assigned_tier ?? submission.assigned_tier}`
                      : 'Atanmadı'}
                  </span>
                  {archetype && (
                    <Badge tone={archetypeTone(archetype.primary)}>
                      {archetype.title_tr}
                    </Badge>
                  )}
                </div>

                {archetype ? (
                  <div className="flex flex-col gap-2">
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--bg-well)]">
                      <div
                        style={{ width: `${archetype.percentages.archivist}%` }}
                        className="bg-[var(--archetype-archivist-solid)]"
                        title={`Arşivci %${archetype.percentages.archivist}`}
                      />
                      <div
                        style={{ width: `${archetype.percentages.balanced}%` }}
                        className="bg-[var(--archetype-balanced-solid)]"
                        title={`Dengeli %${archetype.percentages.balanced}`}
                      />
                      <div
                        style={{ width: `${archetype.percentages.localizer}%` }}
                        className="bg-[var(--archetype-localizer-solid)]"
                        title={`Lokalizatör %${archetype.percentages.localizer}`}
                      />
                    </div>
                    <div className="flex flex-wrap justify-between gap-2 font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                      <span>
                        <strong className="text-[var(--archetype-archivist)]">
                          Arşivci
                        </strong>{' '}
                        %{archetype.percentages.archivist}
                      </span>
                      <span>
                        <strong className="text-[var(--archetype-balanced)]">
                          Dengeli
                        </strong>{' '}
                        %{archetype.percentages.balanced}
                      </span>
                      <span>
                        <strong className="text-[var(--archetype-localizer)]">
                          Lokalizatör
                        </strong>{' '}
                        %{archetype.percentages.localizer}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="m-0 text-xs text-[var(--ink-muted)]">
                    Bölüm 2 arketip sonucu henüz hesaplanmamış.
                  </p>
                )}
              </div>

              {/* Eksen 2: Doküman & Zanaat */}
              <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-5 lg:border-t-0 lg:px-6 lg:pt-0">
                <span className="nav-label-upper text-[var(--ink-subtle)]">
                  Eksen 2 · Doküman &amp; Zanaat
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="font-serif text-2xl font-bold text-[var(--ink-heading)] tabular-nums">
                    {typeof (details.review?.document_craft_score ??
                      submission.document_craft_score) === 'number'
                      ? `${details.review?.document_craft_score ?? submission.document_craft_score} / 5`
                      : 'Puanlanmadı'}
                  </span>
                  <span className="text-xs text-[var(--ink-muted)]">
                    Doküman Özeni Skoru
                  </span>
                </div>

                {formatOverview ? (
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge
                        tone={formatOverview.used_bold ? 'success' : 'neutral'}
                        size="sm"
                        className="normal-case tracking-normal"
                      >
                        Kalın {formatOverview.used_bold ? '✓' : '—'}
                      </Badge>
                      <Badge
                        tone={formatOverview.used_italic ? 'success' : 'neutral'}
                        size="sm"
                        className="normal-case tracking-normal"
                      >
                        İtalik {formatOverview.used_italic ? '✓' : '—'}
                      </Badge>
                      <Badge
                        tone={formatOverview.used_color ? 'success' : 'neutral'}
                        size="sm"
                        className="normal-case tracking-normal"
                      >
                        Renk {formatOverview.used_color ? '✓' : '—'}
                      </Badge>
                    </div>
                    <p className="m-0 font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                      Toplam {formatOverview.total_blocks_created} blok ·{' '}
                      Biçimsiz panel: {formatOverview.panels_without_formatting}
                    </p>
                  </div>
                ) : (
                  <p className="m-0 text-xs text-[var(--ink-muted)]">
                    Biçimlendirme özeti henüz oluşmamış.
                  </p>
                )}
              </div>

              {/* Hız & Özgünlük Telemetrisi */}
              <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-5 lg:border-t-0 lg:pl-6 lg:pt-0">
                <span className="nav-label-upper text-[var(--ink-subtle)]">
                  Hız &amp; Özgünlük Telemetrisi
                </span>
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="font-serif text-2xl font-bold text-[var(--ink-heading)] tabular-nums">
                    {formatDurationTr(submission.total_duration_sec)}
                  </span>
                  {writingWpm > 0 && (
                    <span className="font-mono text-xs text-[var(--ink-muted)] tabular-nums">
                      ~{writingWpm} kelime/dk
                    </span>
                  )}
                  <Badge
                    tone={telemetry?.suspicion_flag ? 'warning' : 'success'}
                    size="sm"
                    icon={
                      telemetry?.suspicion_flag ? (
                        <ShieldAlert className="h-3 w-3" />
                      ) : (
                        <ShieldCheck className="h-3 w-3" />
                      )
                    }
                  >
                    {telemetry?.writing_integrity_label === 'high_paste'
                      ? 'Yoğun Yapıştırma'
                      : telemetry?.writing_integrity_label === 'minor_paste'
                        ? 'Kısmi Yapıştırma'
                        : 'Doğrudan Yazım'}
                  </Badge>
                </div>

                {telemetry && (
                  <div className="flex flex-col gap-1.5 font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                    <div>
                      Paste:{' '}
                      <strong className="text-[var(--ink-strong)]">
                        {telemetry.total_paste_events}
                      </strong>{' '}
                      · Maks oran:{' '}
                      <strong
                        className={
                          telemetry.max_pasted_char_ratio >= 0.45
                            ? 'text-[var(--semantic-error)]'
                            : telemetry.max_pasted_char_ratio >= 0.15
                              ? 'text-[var(--semantic-warning)]'
                              : 'text-[var(--ink-strong)]'
                        }
                      >
                        {formatPercent(telemetry.max_pasted_char_ratio)}
                      </strong>{' '}
                      · Sekme değişimi:{' '}
                      <strong className="text-[var(--ink-strong)]">
                        {telemetry.total_tab_blurs}
                      </strong>
                    </div>
                    <div className="text-[var(--ink-subtle)]">
                      B1: {formatDurationTr(telemetry.stage_durations_sec.stage1)} · B2:{' '}
                      {formatDurationTr(telemetry.stage_durations_sec.stage2)} · B3:{' '}
                      {formatDurationTr(telemetry.stage_durations_sec.stage3)} · B4:{' '}
                      {formatDurationTr(telemetry.stage_durations_sec.stage4)}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Aday Profil Özeti (sade hairline definition list) */}
            <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-[var(--border-subtle)] pt-5 text-xs sm:grid-cols-3 lg:grid-cols-5">
              <div>
                <dt className="text-[var(--ink-subtle)]">Ad Soyad / Yaş</dt>
                <dd className="m-0 mt-0.5 font-medium text-[var(--ink-heading)]">
                  {profile.full_name || '—'}
                  {profile.age ? ` (${profile.age})` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--ink-subtle)]">Mahlas</dt>
                <dd className="m-0 mt-0.5 font-medium text-[var(--ink-heading)]">
                  {profile.nickname || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--ink-subtle)]">WhatsApp</dt>
                <dd className="m-0 mt-0.5 font-medium text-[var(--ink-heading)]">
                  {profile.whatsapp_consent
                    ? profile.whatsapp_contact || 'İzin var (numara boş)'
                    : 'İletişim izni yok'}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--ink-subtle)]">Eğitim / Kapasite</dt>
                <dd className="m-0 mt-0.5 font-medium text-[var(--ink-heading)]">
                  {formatEducationLabel(profile.education_status)}
                  {profile.weekly_capacity ? ` · ${profile.weekly_capacity}` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--ink-subtle)]">Davet / Öz Puan</dt>
                <dd className="m-0 mt-0.5 font-mono font-medium text-[var(--ink-heading)] tabular-nums">
                  {submission.invite_code || '—'} · {profile.self_rating ?? '—'}/5
                </dd>
              </div>
              <div className="col-span-2 sm:col-span-3 lg:col-span-2">
                <dt className="text-[var(--ink-subtle)]">Deneyim</dt>
                <dd className="m-0 mt-0.5 text-[var(--ink-strong)]">
                  {profile.has_experience
                    ? profile.experience_details || 'Deneyimli (detay belirtilmemiş)'
                    : 'Önceki çeviri deneyimi yok'}
                </dd>
              </div>
              <div className="col-span-2 sm:col-span-3 lg:col-span-3">
                <dt className="text-[var(--ink-subtle)]">
                  Evrenler, Türler &amp; Takip Edilen Seriler
                </dt>
                <dd className="m-0 mt-0.5 text-[var(--ink-strong)]">
                  {[
                    profile.universes?.length
                      ? `Evren: ${profile.universes.join(', ')}`
                      : null,
                    profile.preferred_genres?.length
                      ? `Tür: ${profile.preferred_genres.join(', ')}`
                      : null,
                    profile.followed_series
                      ? `Seriler: ${profile.followed_series}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || '—'}
                </dd>
              </div>
            </dl>
          </section>

          {/* ================================================================
           * İKİ SÜTUNLU İNCELEME ALANI (Sol: Panel & Yanıtlar | Sağ: Sticky Rubrik)
           * ================================================================ */}
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_390px]">
            {/* SOL SÜTUN: Yanıtlar & Format Denetçisi */}
            <div className="flex min-w-0 flex-col gap-6">
              {/* Opsiyonel Açılır Bölüm 2 MCQ Özeti */}
              {stage2Questions.length > 0 && (
                <section className="border-b border-[var(--border-subtle)] pb-4">
                  <button
                    type="button"
                    onClick={() => setStage2Expanded((prev) => !prev)}
                    aria-expanded={stage2Expanded}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 py-2 text-left"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="nav-label-upper text-[var(--ink-muted)]">
                        Bölüm 2 · Çeviri Arketipi Seçimleri
                      </span>
                      <Badge tone="neutral" size="sm">
                        {stage2Questions.length} Soru
                      </Badge>
                    </div>
                    {stage2Expanded ? (
                      <ChevronUp className="h-4 w-4 text-[var(--ink-muted)]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[var(--ink-muted)]" />
                    )}
                  </button>

                  {stage2Expanded && (
                    <div className="mt-3 flex flex-col divide-y divide-[var(--border-subtle)]">
                      {stage2Questions.map((q) => {
                        const ans = details.answers[q.id];
                        const chosen = q.options?.find(
                          (opt) => opt.id === ans?.selected_option,
                        );
                        return (
                          <div key={q.id} className="py-3 text-sm">
                            <p className="m-0 font-semibold text-[var(--ink-heading)]">
                              {q.title}
                            </p>
                            {q.prompt_note && (
                              <p className="m-0 mt-0.5 text-xs text-[var(--ink-muted)]">
                                {q.prompt_note}
                              </p>
                            )}
                            <p className="m-0 mt-2 text-xs text-[var(--ink-strong)]">
                              <span className="text-[var(--ink-subtle)]">
                                Adayın Seçimi:{' '}
                              </span>
                              {chosen ? (
                                <>
                                  <strong className="font-mono uppercase text-[var(--brand-tag)]">
                                    {chosen.id})
                                  </strong>{' '}
                                  {chosen.text}
                                </>
                              ) : (
                                <span className="italic text-[var(--ink-subtle)]">
                                  Yanıtlanmadı
                                </span>
                              )}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* Bölüm 3 & Bölüm 4 Yanıtları */}
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="m-0 text-xl text-[var(--ink-heading)]">
                  Çeviri, Devamlılık ve Redaksiyon Yanıtları
                </h2>
                <span className="font-mono text-xs text-[var(--ink-muted)] tabular-nums">
                  {richQuestions.length} Görev
                </span>
              </div>

              {richQuestions.length === 0 && orphanAnswerIds.length === 0 ? (
                <div className="border-y border-[var(--border-subtle)] py-10 text-center text-sm text-[var(--ink-muted)]">
                  Sistemde henüz Bölüm 3 veya Bölüm 4 sorusu tanımlı değil.{' '}
                  <Link to="/admin/cms" className="underline">
                    Soru Yönetimi (CMS)
                  </Link>{' '}
                  ekranından ekleyebilirsiniz.
                </div>
              ) : (
                <div className="flex flex-col divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                  {richQuestions.map((question) => {
                    const answer = details.answers[question.id];
                    const rules = rulesMap[question.id];
                    const highPaste = (answer?.pasted_char_ratio ?? 0) >= 0.45;
                    const minorPaste =
                      !highPaste && (answer?.pasted_char_ratio ?? 0) >= 0.15;

                    return (
                      <article
                        key={question.id}
                        className="flex flex-col gap-4 py-7"
                      >
                        {/* Soru Başlığı */}
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                              <Badge tone="neutral" size="sm">
                                Bölüm {question.stage}
                              </Badge>
                              {question.tier && (
                                <Badge tone="brand" size="sm">
                                  Tier {question.tier}
                                </Badge>
                              )}
                              <Badge tone="info" size="sm">
                                {questionTypeLabel(question.type)}
                              </Badge>
                            </div>
                            <h3 className="m-0 text-lg font-semibold text-[var(--ink-heading)]">
                              {question.title}
                            </h3>
                            {question.prompt_note && (
                              <p className="m-0 mt-1 text-xs leading-relaxed text-[var(--ink-muted)]">
                                {question.prompt_note}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Redaksiyon kusurlu kaynak metin */}
                        {question.type === 'redaction' &&
                          question.source_text_to_redact && (
                            <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs leading-relaxed">
                              <span className="nav-label-upper mr-2 text-[var(--ink-subtle)]">
                                Kaynak Kusurlu Metin
                              </span>
                              <span className="text-[var(--ink-strong)]">
                                {question.source_text_to_redact}
                              </span>
                            </div>
                          )}

                        {/* Çizgi Roman Panel Görseli (Compact — tıklayınca Lightbox Zoom!) */}
                        {question.image_urls.length > 0 && (
                          <ComicViewer
                            imageUrls={question.image_urls}
                            title={question.title}
                            compact
                          />
                        )}

                        {/* Adayın Temizlenmiş Zengin Metin Yanıtı */}
                        <div className="flex flex-col gap-1.5">
                          <span className="nav-label-upper text-[var(--ink-subtle)]">
                            Adayın Çevirisi
                          </span>
                          <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-well)] px-4 py-3.5">
                            <SanitizedRichText html={answer?.rich_text_html} />
                          </div>
                        </div>

                        {/* Yarı Otomatik Format Denetçisi */}
                        <FormatDiagnosticsPanel answer={answer} rules={rules} />

                        {/* Soru Bazlı Telemetri Satırı */}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-[var(--ink-subtle)]" />
                            Süre:{' '}
                            <strong className="text-[var(--ink-strong)]">
                              {formatDurationTr(answer?.duration_sec ?? 0)}
                            </strong>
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
                            Yapıştırma:{' '}
                            <strong className="text-current">
                              {answer?.paste_events_count ?? 0} kez (
                              {formatPercent(answer?.pasted_char_ratio)})
                            </strong>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Eye className="h-3.5 w-3.5 text-[var(--ink-subtle)]" />
                            Odak Kaybı:{' '}
                            <strong className="text-[var(--ink-strong)]">
                              {answer?.tab_blur_count ?? 0}
                            </strong>
                          </span>
                        </div>

                        {/* Soru Bazlı Admin Notu */}
                        <div className="flex flex-col gap-1">
                          <label
                            htmlFor={`qnote-${question.id}`}
                            className="text-xs font-medium text-[var(--ink-muted)]"
                          >
                            Soru İçi Editör Notu (Word çıktısına da eklenir)
                          </label>
                          <TextInput
                            id={`qnote-${question.id}`}
                            value={questionNotes[question.id] ?? ''}
                            onChange={(e) =>
                              handleQuestionNoteChange(question.id, e.target.value)
                            }
                            placeholder="Örn: 3. balondaki deyim uyarlaması çok iyi, arka plan tabelası atlanmış."
                            className="h-10 text-sm"
                          />
                        </div>
                      </article>
                    );
                  })}

                  {/* CMS'den silinmiş ama yanıtı kalmış yetim sorular */}
                  {orphanAnswerIds.map((qId) => {
                    const answer = details.answers[qId];
                    return (
                      <article key={qId} className="flex flex-col gap-3 py-6">
                        <div className="flex items-center gap-2">
                          <Badge tone="neutral" size="sm">
                            Arşiv Soru
                          </Badge>
                          <span className="font-mono text-xs text-[var(--ink-muted)]">
                            {qId}
                          </span>
                        </div>
                        <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-well)] px-4 py-3.5">
                          <SanitizedRichText html={answer?.rich_text_html} />
                        </div>
                        <FormatDiagnosticsPanel
                          answer={answer}
                          rules={rulesMap[qId]}
                        />
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            {/* SAĞ SÜTUN: Sticky 5 Kriterli Standart Puanlama Rubriği & Karar Paneli */}
            <aside
              aria-label="Puanlama rubriği ve karar paneli"
              className="lg:sticky lg:top-[88px] lg:self-start"
            >
              <div className="rounded-[var(--radius-panel)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
                <div className="mb-4 flex items-baseline justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                  <div>
                    <h2 className="m-0 text-lg text-[var(--ink-heading)]">
                      Puanlama Rubriği
                    </h2>
                    <p className="m-0 mt-0.5 text-xs text-[var(--ink-muted)]">
                      5 standart kriter · 1–5 ölçeği
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="font-serif text-2xl font-bold text-[var(--ink-heading)] tabular-nums">
                      {rubricAverage}
                    </span>
                    <span className="block font-mono text-[10px] uppercase tracking-wider text-[var(--ink-subtle)]">
                      Ortalama
                    </span>
                  </div>
                </div>

                {/* 5 Kriter Puan Seçicileri */}
                <div className="flex flex-col gap-3.5">
                  {RUBRIC_ITEMS.map((item) => {
                    const current = rubricScores[item.key];
                    return (
                      <div key={item.key} className="flex flex-col gap-1.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--ink-high-contrast)]">
                            {item.label}
                          </span>
                          <span className="font-mono text-xs font-bold text-[var(--brand-tag)] tabular-nums">
                            {current}/5
                          </span>
                        </div>
                        <div
                          className="grid grid-cols-5 gap-1"
                          role="radiogroup"
                          aria-label={item.label}
                        >
                          {([1, 2, 3, 4, 5] as ScoreValue[]).map((val) => {
                            const selected = current === val;
                            return (
                              <button
                                key={val}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                onClick={() => handleScoreChange(item.key, val)}
                                className={[
                                  'h-8 cursor-pointer rounded-[var(--radius-control)] border font-mono text-xs font-bold tabular-nums transition-colors',
                                  selected
                                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                                    : 'border-[var(--border-strong)] bg-[var(--bg-well)] text-[var(--ink-body)] hover:border-[var(--ink-muted)] hover:text-[var(--ink-heading)]',
                                ].join(' ')}
                              >
                                {val}
                              </button>
                            );
                          })}
                        </div>
                        <p className="m-0 text-[11px] leading-snug text-[var(--ink-subtle)]">
                          {item.hint}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Atanan Dil Seviyesi (Tier 1–4) */}
                <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
                  <span className="mb-2 block text-xs font-semibold text-[var(--ink-high-contrast)]">
                    Atanan Dil Seviyesi
                  </span>
                  <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Atanan Dil Seviyesi">
                    {TIER_OPTIONS.map((opt) => {
                      const selected = assignedTier === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => {
                            setAssignedTier(opt.value);
                            setSaveMessage(null);
                          }}
                          className={[
                            'flex cursor-pointer flex-col items-center rounded-[var(--radius-control)] border px-1.5 py-2 transition-colors',
                            selected
                              ? 'border-[var(--brand-tag)] bg-[var(--bg-panel-tint)] text-[var(--ink-heading)]'
                              : 'border-[var(--border-strong)] bg-[var(--bg-well)] text-[var(--ink-muted)] hover:border-[var(--ink-muted)] hover:text-[var(--ink-heading)]',
                          ].join(' ')}
                        >
                          <span className="font-mono text-xs font-bold">
                            {opt.label}
                          </span>
                          <span className="text-[10px] text-[var(--ink-subtle)]">
                            {opt.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Doküman Özeni Genel Skoru */}
                <div className="mt-4 border-t border-[var(--border-subtle)] pt-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <label
                      htmlFor="craft-score-range"
                      className="text-xs font-semibold text-[var(--ink-high-contrast)]"
                    >
                      Doküman Özeni Genel Skoru
                    </label>
                    <div className="flex items-center gap-2">
                      {craftManuallySet && (
                        <button
                          type="button"
                          onClick={() => {
                            setCraftManuallySet(false);
                            setDocumentCraftScore(rubricScores.document_craft);
                          }}
                          className="cursor-pointer text-[11px] text-[var(--link-rest)] hover:text-[var(--link-hover)]"
                        >
                          Rubriğe eşitle
                        </button>
                      )}
                      <span className="font-mono text-xs font-bold text-[var(--ink-heading)] tabular-nums">
                        {documentCraftScore} / 5
                      </span>
                    </div>
                  </div>
                  <input
                    id="craft-score-range"
                    type="range"
                    min={1}
                    max={5}
                    step={0.5}
                    value={documentCraftScore}
                    onChange={(e) => {
                      setCraftManuallySet(true);
                      setDocumentCraftScore(Number(e.target.value));
                      setSaveMessage(null);
                    }}
                    className="w-full cursor-pointer accent-[var(--brand-primary)]"
                  />
                </div>

                {/* Başvuru Durumu */}
                <div className="mt-4 border-t border-[var(--border-subtle)] pt-4">
                  <span className="mb-2 block text-xs font-semibold text-[var(--ink-high-contrast)]">
                    Başvuru Durumu
                  </span>
                  <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Başvuru Durumu">
                    {STATUS_OPTIONS.map((opt) => {
                      const selected = status === opt.value;
                      const activeTone =
                        opt.value === 'accepted'
                          ? 'border-[var(--semantic-success)] bg-[var(--semantic-success-bg)] text-[var(--semantic-success)]'
                          : opt.value === 'rejected'
                            ? 'border-[var(--semantic-error)] bg-[var(--semantic-error-bg)] text-[var(--semantic-error)]'
                            : opt.value === 'reviewed'
                              ? 'border-[var(--semantic-info)] bg-[var(--semantic-info-bg)] text-[var(--semantic-info)]'
                              : 'border-[var(--semantic-warning)] bg-[var(--semantic-warning-bg)] text-[var(--semantic-warning)]';

                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => {
                            setStatus(opt.value);
                            setSaveMessage(null);
                          }}
                          className={[
                            'h-9 cursor-pointer rounded-[var(--radius-control)] border text-xs font-semibold transition-colors',
                            selected
                              ? activeTone
                              : 'border-[var(--border-strong)] bg-[var(--bg-well)] text-[var(--ink-muted)] hover:border-[var(--ink-muted)] hover:text-[var(--ink-heading)]',
                          ].join(' ')}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Etiketler */}
                <div className="mt-4 border-t border-[var(--border-subtle)] pt-4">
                  <span className="mb-2 block text-xs font-semibold text-[var(--ink-high-contrast)]">
                    Etiketler
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_TAGS.map((tag) => (
                      <Chip
                        key={tag}
                        selected={tags.includes(tag)}
                        onToggle={() => handleToggleTag(tag)}
                        className="!px-2.5 !py-1 !text-[11px]"
                      >
                        {tag}
                      </Chip>
                    ))}
                  </div>

                  {/* Özel eklenen etiketler */}
                  {tags.some((t) => !PRESET_TAGS.includes(t)) && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {tags
                        .filter((t) => !PRESET_TAGS.includes(t))
                        .map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--brand-tag)] bg-[var(--bg-panel-tint)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-heading)]"
                          >
                            {tag}
                            <button
                              type="button"
                              onClick={() => handleToggleTag(tag)}
                              aria-label={`${tag} etiketini kaldır`}
                              className="cursor-pointer text-[var(--ink-muted)] hover:text-white"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                    </div>
                  )}

                  <form
                    onSubmit={handleAddCustomTag}
                    className="mt-2.5 flex items-center gap-1.5"
                  >
                    <TextInput
                      value={customTagInput}
                      onChange={(e) => setCustomTagInput(e.target.value)}
                      placeholder="Özel etiket ekle..."
                      className="h-9 text-xs"
                    />
                    <Button
                      type="submit"
                      variant="secondary"
                      size="sm"
                      leftIcon={<Plus className="h-3.5 w-3.5" />}
                      className="h-9 shrink-0"
                    >
                      Ekle
                    </Button>
                  </form>
                </div>

                {/* İç İnceleme Notları */}
                <div className="mt-4 border-t border-[var(--border-subtle)] pt-4">
                  <label
                    htmlFor="internal-notes"
                    className="mb-1.5 block text-xs font-semibold text-[var(--ink-high-contrast)]"
                  >
                    İç İnceleme Notları
                  </label>
                  <TextArea
                    id="internal-notes"
                    rows={3}
                    value={internalNotes}
                    onChange={(e) => {
                      setInternalNotes(e.target.value);
                      setSaveMessage(null);
                    }}
                    placeholder="Yalnızca yönetici ekibinin göreceği genel karar notu..."
                    className="text-xs"
                  />
                </div>

                {/* Kayıt Geri Bildirimi & CTA */}
                <div className="mt-5 flex flex-col gap-2.5">
                  {saveMessage && (
                    <div
                      role={saveMessage.type === 'error' ? 'alert' : 'status'}
                      className={[
                        'flex items-center gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-xs font-medium',
                        saveMessage.type === 'success'
                          ? 'border-[var(--semantic-success)]/35 bg-[var(--semantic-success-bg)] text-[var(--semantic-success)]'
                          : 'border-[var(--semantic-error)]/35 bg-[var(--semantic-error-bg)] text-[var(--semantic-error)]',
                      ].join(' ')}
                    >
                      {saveMessage.type === 'success' ? (
                        <Check className="h-4 w-4 shrink-0" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                      )}
                      <span>{saveMessage.text}</span>
                    </div>
                  )}

                  <Button
                    variant="primary"
                    size="md"
                    fullWidth
                    loading={saving}
                    leftIcon={<Save className="h-4 w-4" />}
                    onClick={() => void handleSaveReview()}
                  >
                    Değerlendirmeyi Kaydet
                  </Button>
                </div>
              </div>
            </aside>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

export default AdminSubmissionDetailPage;
