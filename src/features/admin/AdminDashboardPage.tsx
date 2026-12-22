import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Flag,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import {
  Badge,
  type BadgeTone,
  Button,
  Chip,
  SelectField,
  TextInput,
} from '@/components/ui';
import { listAllSubmissionsAdmin } from '@/lib/adminRepository';
import { formatDurationTr } from '@/lib/telemetryAggregator';
import type {
  ArchetypePrimary,
  SubmissionDoc,
  SubmissionStatus,
  TimestampLike,
} from '@/types/schema';

type StatusFilter = 'all' | 'pending' | 'reviewed' | 'accepted' | 'rejected';
type ArchetypeFilter = 'all' | ArchetypePrimary;
type TierFilter = 'all' | '1' | '2' | '3' | '4' | 'unassigned';

const STATUS_FILTER_OPTIONS: readonly { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Tümü' },
  { value: 'pending', label: 'Bekliyor' },
  { value: 'reviewed', label: 'İncelendi' },
  { value: 'accepted', label: 'Kabul' },
  { value: 'rejected', label: 'Red' },
] as const;

const ARCHETYPE_OPTIONS = [
  { value: 'all', label: 'Tüm Arketipler' },
  { value: 'archivist', label: 'Arşivci' },
  { value: 'balanced', label: 'Dengeli' },
  { value: 'localizer', label: 'Lokalizatör' },
  { value: 'hybrid', label: 'Esnek / Hibrit' },
];

const TIER_OPTIONS = [
  { value: 'all', label: 'Tüm Seviyeler' },
  { value: '1', label: 'Seviye 1' },
  { value: '2', label: 'Seviye 2' },
  { value: '3', label: 'Seviye 3' },
  { value: '4', label: 'Seviye 4' },
  { value: 'unassigned', label: 'Atanmamış' },
];

const STATUS_BADGE_MAP: Record<SubmissionStatus, { label: string; tone: BadgeTone }> = {
  draft: { label: 'Taslak', tone: 'neutral' },
  pending: { label: 'Bekliyor', tone: 'warning' },
  reviewed: { label: 'İncelendi', tone: 'info' },
  accepted: { label: 'Kabul', tone: 'success' },
  rejected: { label: 'Red', tone: 'danger' },
};

const ARCHETYPE_BADGE_MAP: Record<ArchetypePrimary, { label: string; tone: BadgeTone }> = {
  archivist: { label: 'Arşivci', tone: 'archivist' },
  balanced: { label: 'Dengeli', tone: 'balanced' },
  localizer: { label: 'Lokalizatör', tone: 'localizer' },
  hybrid: { label: 'Esnek / Hibrit', tone: 'hybrid' },
};

function formatDateTr(value?: TimestampLike): string {
  if (value === undefined || value === null || value === '') {
    return '—';
  }
  const date = typeof value === 'number' ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function getIntegritySummary(sub: SubmissionDoc): {
  label: string;
  tone: BadgeTone;
} {
  const telemetry = sub.telemetry_summary;
  if (telemetry.suspicion_flag) {
    return { label: 'Şüphe Bayrağı', tone: 'danger' };
  }
  if (telemetry.writing_integrity_label === 'high_paste') {
    return { label: 'Yoğun Yapıştırma', tone: 'danger' };
  }
  if (telemetry.writing_integrity_label === 'minor_paste') {
    return { label: 'Kısmi Yapıştırma', tone: 'warning' };
  }
  return { label: 'Doğrudan Yazım', tone: 'success' };
}

export function AdminDashboardPage() {
  const navigate = useNavigate();

  const [submissions, setSubmissions] = useState<SubmissionDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [archetypeFilter, setArchetypeFilter] = useState<ArchetypeFilter>('all');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [suspicionOnly, setSuspicionOnly] = useState(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const fetchSubmissions = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const list = await listAllSubmissionsAdmin();
      setSubmissions(list);
      setSelectedIds((prev) => prev.filter((id) => list.some((s) => s.id === id)));
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Başvurular yüklenirken bir hata oluştu.';
      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchSubmissions(false);
  }, [fetchSubmissions]);

  const metrics = useMemo(() => {
    let pending = 0;
    let accepted = 0;
    let flagged = 0;
    for (const sub of submissions) {
      if (sub.status === 'pending') pending += 1;
      if (sub.status === 'accepted') accepted += 1;
      if (sub.telemetry_summary?.suspicion_flag) flagged += 1;
    }
    return {
      total: submissions.length,
      pending,
      accepted,
      flagged,
    };
  }, [submissions]);

  const filteredSubmissions = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase('tr-TR');

    return submissions.filter((sub) => {
      if (statusFilter !== 'all' && sub.status !== statusFilter) {
        return false;
      }

      if (archetypeFilter !== 'all') {
        if (sub.archetype_result?.primary !== archetypeFilter) {
          return false;
        }
      }

      if (tierFilter !== 'all') {
        if (tierFilter === 'unassigned') {
          if (sub.assigned_tier !== undefined) return false;
        } else if (String(sub.assigned_tier ?? '') !== tierFilter) {
          return false;
        }
      }

      if (suspicionOnly && !sub.telemetry_summary?.suspicion_flag) {
        return false;
      }

      if (query) {
        const fullName = (sub.candidate_profile?.full_name ?? '').toLocaleLowerCase('tr-TR');
        const nickname = (sub.candidate_profile?.nickname ?? '').toLocaleLowerCase('tr-TR');
        const inviteCode = (sub.invite_code ?? '').toLocaleLowerCase('tr-TR');
        if (!fullName.includes(query) && !nickname.includes(query) && !inviteCode.includes(query)) {
          return false;
        }
      }

      return true;
    });
  }, [submissions, searchQuery, statusFilter, archetypeFilter, tierFilter, suspicionOnly]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== 'all' ||
    archetypeFilter !== 'all' ||
    tierFilter !== 'all' ||
    suspicionOnly;

  function resetFilters() {
    setSearchQuery('');
    setStatusFilter('all');
    setArchetypeFilter('all');
    setTierFilter('all');
    setSuspicionOnly(false);
  }

  function toggleSelection(id: string) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 3) {
        return prev;
      }
      return [...prev, id];
    });
  }

  function handleCompareSelected() {
    if (selectedIds.length < 2) {
      return;
    }
    navigate(`/admin/compare?ids=${encodeURIComponent(selectedIds.join(','))}`);
  }

  return (
    <AdminLayout
      activeNav="dashboard"
      title="Başvurular"
      subtitle="Aday çeviri değerlendirmelerini filtreleyin, özgünlük sinyallerini izleyin ve rubrik incelemesine geçin."
      actions={
        <>
          <Button
            variant="ghost"
            size="sm"
            loading={refreshing}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void fetchSubmissions(true)}
          >
            Yenile
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate('/admin/invites')}
          >
            Davet Kodu Oluştur
          </Button>
        </>
      }
    >
      {/* 4'lü yalın sayısal özet şeridi — kutu yığını yok, 1px hairline ayırıcı */}
      <section
        aria-label="Başvuru özeti"
        className="mb-8 grid grid-cols-2 border-y border-[var(--border-subtle)] sm:grid-cols-4"
      >
        <div className="py-5 pr-4 border-r border-b border-[var(--border-subtle)] sm:border-b-0">
          <div className="nav-label-upper text-[var(--ink-muted)]">Toplam Başvuru</div>
          <div className="mt-2 font-mono text-3xl font-semibold text-[var(--ink-heading)] tabular-nums leading-none">
            {metrics.total}
          </div>
        </div>
        <div className="py-5 pl-4 sm:px-6 border-b border-[var(--border-subtle)] sm:border-b-0 sm:border-r">
          <div className="nav-label-upper text-[var(--ink-muted)]">İnceleme Bekleyen</div>
          <div className="mt-2 font-mono text-3xl font-semibold text-[var(--semantic-warning)] tabular-nums leading-none">
            {metrics.pending}
          </div>
        </div>
        <div className="py-5 pr-4 sm:px-6 border-r border-[var(--border-subtle)]">
          <div className="nav-label-upper text-[var(--ink-muted)]">Kabul Edilen</div>
          <div className="mt-2 font-mono text-3xl font-semibold text-[var(--semantic-success)] tabular-nums leading-none">
            {metrics.accepted}
          </div>
        </div>
        <div className="py-5 pl-4 sm:pl-6">
          <div className="nav-label-upper text-[var(--ink-muted)]">Şüphe Bayraklı</div>
          <div
            className={[
              'mt-2 font-mono text-3xl font-semibold tabular-nums leading-none',
              metrics.flagged > 0
                ? 'text-[var(--semantic-error)]'
                : 'text-[var(--ink-heading)]',
            ].join(' ')}
          >
            {metrics.flagged}
          </div>
        </div>
      </section>

      {/* Pinterest/LinkedIn tarzı yalın filtre şeridi */}
      <section aria-label="Başvuru filtreleri" className="mb-6 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          {/* Arama */}
          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
            <TextInput
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Ad, mahlas veya davet kodu ara…"
              aria-label="Başvurularda ara"
              className="h-10 pl-10 pr-9 text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Aramayı temizle"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--ink-muted)] hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:items-center">
            <div className="lg:w-48">
              <SelectField
                aria-label="Arketipe göre filtrele"
                value={archetypeFilter}
                onChange={(e) => setArchetypeFilter(e.target.value as ArchetypeFilter)}
                options={ARCHETYPE_OPTIONS}
                className="h-10 text-sm"
              />
            </div>

            <div className="lg:w-44">
              <SelectField
                aria-label="Seviyeye göre filtrele"
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value as TierFilter)}
                options={TIER_OPTIONS}
                className="h-10 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Durum pill chip'leri + Şüphe bayrağı toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Durum filtreleri">
            {STATUS_FILTER_OPTIONS.map((option) => (
              <Chip
                key={option.value}
                mode="toggle"
                showCheck={false}
                selected={statusFilter === option.value}
                onToggle={() => setStatusFilter(option.value)}
                className="px-3.5 py-1.5 text-xs"
              >
                {option.label}
              </Chip>
            ))}

            <span className="mx-1 hidden sm:inline-block h-4 w-px bg-[var(--border-subtle)]" aria-hidden="true" />

            <Chip
              mode="toggle"
              showCheck={false}
              selected={suspicionOnly}
              onToggle={setSuspicionOnly}
              className={[
                'px-3.5 py-1.5 text-xs',
                suspicionOnly
                  ? 'border-[var(--semantic-error)] bg-[var(--semantic-error-bg)] text-[var(--semantic-error)] hover:bg-[var(--semantic-error)]/20'
                  : '',
              ].join(' ')}
            >
              <span className="inline-flex items-center gap-1.5">
                <Flag className="h-3 w-3" aria-hidden="true" />
                <span>Şüphe Bayrağı</span>
              </span>
            </Chip>
          </div>

          <div className="flex items-center gap-3 text-xs text-[var(--ink-muted)]">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="font-medium text-[var(--link-rest)] hover:text-[var(--link-hover)] cursor-pointer"
              >
                Filtreleri Temizle
              </button>
            )}
            <span className="font-mono tabular-nums">
              {filteredSubmissions.length} / {submissions.length} kayıt
            </span>
          </div>
        </div>
      </section>

      {/* Yan yana kıyaslama seçim çubuğu */}
      {selectedIds.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border border-[var(--border-strong)] bg-[var(--bg-surface)] rounded-[var(--radius-control)] px-4 py-2.5">
          <div className="text-sm text-[var(--ink-high-contrast)]">
            <span className="font-mono font-semibold tabular-nums">{selectedIds.length}</span>{' '}
            aday kıyaslama için seçildi
            <span className="ml-2 text-xs text-[var(--ink-muted)]">
              (2–3 aday yan yana incelenebilir)
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelectedIds([])}
            >
              Seçimi Temizle
            </Button>
            {selectedIds.length >= 2 && (
              <Button
                variant="primary"
                size="sm"
                rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                onClick={handleCompareSelected}
              >
                {`Seçilen ${selectedIds.length} Adayı Kıyasla`}
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Hata durumu */}
      {error && (
        <div
          role="alert"
          className="mb-6 flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--semantic-error)]/35 bg-[var(--semantic-error-bg)] px-4 py-3 text-sm text-[var(--semantic-error)]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <Button variant="danger" size="sm" onClick={() => void fetchSubmissions(false)}>
            Tekrar Dene
          </Button>
        </div>
      )}

      {/* İçerik: Yükleniyor / Boş / Tablo */}
      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-[var(--ink-muted)]">
          <Loader2
            className="mr-2.5 h-4 w-4 animate-spin text-[var(--brand-tag)]"
            aria-hidden="true"
          />
          <span>Başvurular yükleniyor…</span>
        </div>
      ) : submissions.length === 0 ? (
        <div className="border-y border-[var(--border-subtle)] py-16 text-center">
          <h2 className="font-serif text-xl font-bold text-[var(--ink-heading)]">
            Henüz başvuru bulunmuyor
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--ink-muted)] leading-relaxed">
            Adayların sınava başlayabilmesi için zorunlu davet kodu oluşturabilir veya
            Soru CMS ekranından sınav panellerini gözden geçirebilirsiniz.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button variant="primary" size="sm" onClick={() => navigate('/admin/invites')}>
              Davet Kodu Oluştur
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate('/admin/cms')}>
              Soru CMS&apos;e Git
            </Button>
          </div>
        </div>
      ) : filteredSubmissions.length === 0 ? (
        <div className="border-y border-[var(--border-subtle)] py-14 text-center">
          <p className="text-sm font-medium text-[var(--ink-high-contrast)]">
            Seçili filtrelere uyan başvuru bulunamadı.
          </p>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            Arama terimini veya durum/seviye filtrelerini gevşetmeyi deneyin.
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-4"
            onClick={resetFilters}
          >
            Filtreleri Temizle
          </Button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--border-strong)]">
                <th className="w-10 py-3 pr-2" scope="col">
                  <span className="sr-only">Kıyaslama seçimi</span>
                </th>
                <th className="py-3 pr-4 nav-label-upper text-[var(--ink-muted)] font-semibold" scope="col">
                  Aday / Mahlas
                </th>
                <th className="py-3 px-3 nav-label-upper text-[var(--ink-muted)] font-semibold" scope="col">
                  Arketip
                </th>
                <th className="py-3 px-3 nav-label-upper text-[var(--ink-muted)] font-semibold" scope="col">
                  Seviye &amp; Özen
                </th>
                <th className="py-3 px-3 nav-label-upper text-[var(--ink-muted)] font-semibold" scope="col">
                  Süre
                </th>
                <th className="py-3 px-3 nav-label-upper text-[var(--ink-muted)] font-semibold" scope="col">
                  Özgünlük / Telemetri
                </th>
                <th className="py-3 px-3 nav-label-upper text-[var(--ink-muted)] font-semibold" scope="col">
                  Durum
                </th>
                <th className="py-3 px-3 nav-label-upper text-[var(--ink-muted)] font-semibold" scope="col">
                  Tarih
                </th>
                <th className="py-3 pl-3 text-right nav-label-upper text-[var(--ink-muted)] font-semibold" scope="col">
                  İşlem
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredSubmissions.map((sub) => {
                const isSelected = selectedIds.includes(sub.id);
                const selectionDisabled = !isSelected && selectedIds.length >= 3;
                const statusInfo = STATUS_BADGE_MAP[sub.status] ?? STATUS_BADGE_MAP.pending;
                const archetypePrimary = sub.archetype_result?.primary;
                const archetypeInfo = archetypePrimary
                  ? ARCHETYPE_BADGE_MAP[archetypePrimary]
                  : null;
                const integrity = getIntegritySummary(sub);
                const telemetry = sub.telemetry_summary;
                const pasteCount = telemetry?.total_paste_events ?? 0;
                const blurCount = telemetry?.total_tab_blurs ?? 0;
                const maxPastePct = Math.round((telemetry?.max_pasted_char_ratio ?? 0) * 100);
                const displayDate = sub.submitted_at ?? sub.updated_at ?? sub.created_at;

                return (
                  <tr
                    key={sub.id}
                    className={[
                      'border-b border-[var(--border-subtle)] transition-colors',
                      isSelected
                        ? 'bg-[var(--bg-panel-tint)]/35'
                        : 'hover:bg-[var(--bg-surface)]/75',
                    ].join(' ')}
                  >
                    <td className="py-3.5 pr-2 align-middle">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={selectionDisabled}
                        onChange={() => toggleSelection(sub.id)}
                        aria-label={`${sub.candidate_profile?.full_name || 'Aday'} kıyaslama için seç`}
                        title={
                          selectionDisabled
                            ? 'En fazla 3 aday aynı anda kıyaslanabilir'
                            : 'Kıyaslama için seç'
                        }
                        className="h-4 w-4 rounded-[2px] border border-[var(--border-strong)] bg-[var(--bg-well)] accent-[var(--brand-primary)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                      />
                    </td>

                    {/* Aday / Mahlas + Davet kodu */}
                    <td className="py-3.5 pr-4 align-middle">
                      <div className="font-semibold text-sm text-[var(--ink-heading)] leading-snug">
                        {sub.candidate_profile?.full_name || 'İsimsiz Aday'}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--ink-muted)]">
                        <span>{sub.candidate_profile?.nickname || '—'}</span>
                        {sub.invite_code && (
                          <span className="font-mono text-[11px] text-[var(--ink-strong)]">
                            {sub.invite_code}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Arketip */}
                    <td className="py-3.5 px-3 align-middle">
                      {archetypeInfo ? (
                        <Badge tone={archetypeInfo.tone} size="sm">
                          {archetypeInfo.label}
                        </Badge>
                      ) : (
                        <span className="text-xs text-[var(--ink-subtle)]">Hesaplanmadı</span>
                      )}
                    </td>

                    {/* Seviye & Özen */}
                    <td className="py-3.5 px-3 align-middle">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-xs font-semibold text-[var(--ink-high-contrast)]">
                          {sub.assigned_tier ? `Seviye ${sub.assigned_tier}` : 'Atanmamış'}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                          {typeof sub.document_craft_score === 'number'
                            ? `Özen: ${sub.document_craft_score}/100`
                            : 'Özen: —'}
                        </span>
                      </div>
                    </td>

                    {/* Süre */}
                    <td className="py-3.5 px-3 align-middle font-mono text-xs text-[var(--ink-strong)] tabular-nums whitespace-nowrap">
                      {formatDurationTr(sub.total_duration_sec ?? 0)}
                    </td>

                    {/* Özgünlük / Telemetri */}
                    <td className="py-3.5 px-3 align-middle">
                      <div className="flex flex-col items-start gap-1">
                        <Badge
                          tone={integrity.tone}
                          size="sm"
                          dot={telemetry?.suspicion_flag}
                        >
                          {integrity.label}
                        </Badge>
                        <span className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums whitespace-nowrap">
                          {pasteCount} yapıştırma (maks %{maxPastePct}) · {blurCount} sekme
                        </span>
                      </div>
                    </td>

                    {/* Durum */}
                    <td className="py-3.5 px-3 align-middle">
                      <Badge tone={statusInfo.tone} size="sm" dot>
                        {statusInfo.label}
                      </Badge>
                    </td>

                    {/* Tarih */}
                    <td className="py-3.5 px-3 align-middle font-mono text-xs text-[var(--ink-muted)] tabular-nums whitespace-nowrap">
                      {formatDateTr(displayDate)}
                    </td>

                    {/* İşlem */}
                    <td className="py-3.5 pl-3 text-right align-middle whitespace-nowrap">
                      <Link
                        to={`/admin/submissions/${sub.id}`}
                        className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-semibold text-[var(--ink-high-contrast)] hover:bg-[var(--bg-panel-hover)] hover:text-white transition-colors"
                      >
                        <span>İncele</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </AdminLayout>
  );
}
