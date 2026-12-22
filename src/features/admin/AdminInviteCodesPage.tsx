import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import {
  Badge,
  Button,
  FormField,
  SelectField,
  TextInput,
} from '@/components/ui';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import {
  createInviteCode,
  deleteInviteCode,
  listInviteCodes,
  toggleInviteCodeActive,
} from '@/lib/adminRepository';
import type { InviteCodeDoc, TimestampLike } from '@/types/schema';

const MAX_USE_OPTIONS = [
  { value: '1', label: '1 — Tek Kullanımlık' },
  { value: '5', label: '5 Kullanım' },
  { value: '10', label: '10 Kullanım' },
  { value: 'unlimited', label: 'Sınırsız' },
];

type CopyFeedback = {
  code: string;
  kind: 'code' | 'link';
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
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function buildInviteUrl(code: string): string {
  return `${window.location.origin}${window.location.pathname}#/?code=${encodeURIComponent(code)}`;
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fallback'e geç
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function AdminInviteCodesPage() {
  const { admin } = useAdminAuth();

  const [codes, setCodes] = useState<InviteCodeDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [customCode, setCustomCode] = useState('');
  const [label, setLabel] = useState('');
  const [maxUsesSelect, setMaxUsesSelect] = useState('1');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [lastCreatedCode, setLastCreatedCode] = useState<string | null>(null);

  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<CopyFeedback | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const fetchCodes = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const list = await listInviteCodes();
      setCodes(list);
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Davet kodları yüklenirken bir hata oluştu.';
      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchCodes(false);
  }, [fetchCodes]);

  function showCopied(code: string, kind: 'code' | 'link') {
    setCopyFeedback({ code, kind });
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyFeedback(null);
    }, 1800);
  }

  async function handleCopyCode(code: string) {
    const ok = await copyTextSafe(code);
    if (ok) {
      showCopied(code, 'code');
    }
  }

  async function handleCopyLink(code: string) {
    const ok = await copyTextSafe(buildInviteUrl(code));
    if (ok) {
      showCopied(code, 'link');
    }
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    setLastCreatedCode(null);

    const maxUses =
      maxUsesSelect === 'unlimited' ? null : Number.parseInt(maxUsesSelect, 10);

    setCreating(true);
    try {
      const created = await createInviteCode({
        code: customCode.trim() || undefined,
        label: label.trim() || undefined,
        max_uses: Number.isFinite(maxUses as number) ? maxUses : null,
        created_by: admin?.uid ?? 'admin',
      });
      setCodes((prev) => [created, ...prev]);
      setCustomCode('');
      setLabel('');
      setLastCreatedCode(created.code);
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Davet kodu oluşturulamadı.';
      setCreateError(message);
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleActive(item: InviteCodeDoc) {
    setBusyCode(item.code);
    setError(null);
    try {
      const nextActive = !item.active;
      await toggleInviteCodeActive(item.code, nextActive);
      setCodes((prev) =>
        prev.map((row) =>
          row.code === item.code ? { ...row, active: nextActive } : row,
        ),
      );
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Davet kodu durumu güncellenemedi.';
      setError(message);
    } finally {
      setBusyCode(null);
    }
  }

  async function handleConfirmDelete(code: string) {
    setBusyCode(code);
    setError(null);
    try {
      await deleteInviteCode(code);
      setCodes((prev) => prev.filter((row) => row.code !== code));
      setConfirmDeleteCode(null);
      if (lastCreatedCode === code) {
        setLastCreatedCode(null);
      }
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Davet kodu silinemedi.';
      setError(message);
    } finally {
      setBusyCode(null);
    }
  }

  return (
    <AdminLayout
      activeNav="invites"
      title="Davet Kodları"
      subtitle="Sınava yalnızca yetkili adayların giriş yapabilmesi için tek kullanımlık veya grup davet kodları oluşturun ve paylaşın."
      actions={
        <Button
          variant="ghost"
          size="sm"
          loading={refreshing}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          onClick={() => void fetchCodes(true)}
        >
          Yenile
        </Button>
      }
    >
      {/* Yeni Davet Kodu Oluşturma Formu — tek satır/yatay düzen */}
      <section
        aria-labelledby="create-invite-heading"
        className="mb-8 border-b border-[var(--border-subtle)] pb-8"
      >
        <h2
          id="create-invite-heading"
          className="font-sans text-sm font-semibold text-[var(--ink-high-contrast)] mb-4"
        >
          Yeni Davet Kodu Oluştur
        </h2>

        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-4 md:grid-cols-[1.2fr_1.4fr_0.9fr_auto] md:items-end"
          noValidate
        >
          <FormField
            label="Özel Kod"
            hint="Boş bırakılırsa KCR-000-000 formatında otomatik üretilir"
          >
            {({ inputId }) => (
              <TextInput
                id={inputId}
                value={customCode}
                onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                placeholder="KCR-000-000"
                className="h-11 font-mono uppercase tracking-wider text-sm"
                disabled={creating}
              />
            )}
          </FormField>

          <FormField
            label="Aday / Grup Notu"
            hint="Boş bırakılırsa otomatik etiket oluşturulur (örn. Davet #001 · Tek Kullanımlık)"
          >
            {({ inputId }) => (
              <TextInput
                id={inputId}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Boş bırakılırsa otomatik etiket oluşturulur (örn. Davet #001 · Tek Kullanımlık)"
                className="h-11 text-sm"
                disabled={creating}
              />
            )}
          </FormField>

          <FormField label="Kullanım Limiti" hint="Toplam başvuru sayısı">
            {({ inputId }) => (
              <SelectField
                id={inputId}
                value={maxUsesSelect}
                onChange={(e) => setMaxUsesSelect(e.target.value)}
                options={MAX_USE_OPTIONS}
                className="h-11 text-sm"
                disabled={creating}
              />
            )}
          </FormField>

          <div className="md:pb-[22px]">
            <Button
              type="submit"
              variant="primary"
              loading={creating}
              leftIcon={<Plus className="h-4 w-4" />}
              className="h-11 w-full md:w-auto"
            >
              Kod Oluştur
            </Button>
          </div>
        </form>

        {createError && (
          <div
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-[var(--radius-control)] border border-[var(--semantic-error)]/35 bg-[var(--semantic-error-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--semantic-error)]"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{createError}</span>
          </div>
        )}

        {lastCreatedCode && (
          <div
            role="status"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--semantic-success)]/30 bg-[var(--semantic-success-bg)] px-4 py-2.5 text-sm text-[var(--semantic-success)]"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Davet kodu oluşturuldu:</span>
              <code className="font-mono font-semibold tracking-wider text-white">
                {lastCreatedCode}
              </code>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Link2 className="h-3.5 w-3.5" />}
                onClick={() => void handleCopyLink(lastCreatedCode)}
              >
                {copyFeedback?.code === lastCreatedCode && copyFeedback.kind === 'link'
                  ? 'Link Kopyalandı'
                  : 'Davet Linki Kopyala'}
              </Button>
            </div>
          </div>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className="mb-6 flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--semantic-error)]/35 bg-[var(--semantic-error-bg)] px-4 py-3 text-sm text-[var(--semantic-error)]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <Button variant="danger" size="sm" onClick={() => void fetchCodes(false)}>
            Tekrar Dene
          </Button>
        </div>
      )}

      {/* Davet Kodları Tablosu */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-sm text-[var(--ink-muted)]">
          <Loader2
            className="mr-2.5 h-4 w-4 animate-spin text-[var(--brand-tag)]"
            aria-hidden="true"
          />
          <span>Davet kodları yükleniyor…</span>
        </div>
      ) : codes.length === 0 ? (
        <div className="border-b border-[var(--border-subtle)] py-14 text-center">
          <h3 className="text-base font-semibold text-[var(--ink-heading)]">
            Henüz davet kodu oluşturulmadı
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--ink-muted)]">
            Yukarıdaki formdan adaylarınıza özel tek kullanımlık veya grup davet kodları
            üretebilirsiniz.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--border-strong)]">
                <th className="py-3 pr-4 nav-label-upper text-[var(--ink-muted)] font-semibold" scope="col">
                  Kod
                </th>
                <th className="py-3 px-3 nav-label-upper text-[var(--ink-muted)] font-semibold" scope="col">
                  Not
                </th>
                <th className="py-3 px-3 nav-label-upper text-[var(--ink-muted)] font-semibold" scope="col">
                  Kullanım
                </th>
                <th className="py-3 px-3 nav-label-upper text-[var(--ink-muted)] font-semibold" scope="col">
                  Durum
                </th>
                <th className="py-3 px-3 nav-label-upper text-[var(--ink-muted)] font-semibold" scope="col">
                  Oluşturulma
                </th>
                <th className="py-3 pl-3 text-right nav-label-upper text-[var(--ink-muted)] font-semibold" scope="col">
                  İşlemler
                </th>
              </tr>
            </thead>
            <tbody>
              {codes.map((item) => {
                const isExhausted =
                  item.max_uses !== null && item.used_count >= item.max_uses;
                const statusBadge = isExhausted
                  ? { label: 'Doldu', tone: 'warning' as const }
                  : item.active
                    ? { label: 'Aktif', tone: 'success' as const }
                    : { label: 'Pasif', tone: 'neutral' as const };
                const isBusy = busyCode === item.code;
                const isConfirmingDelete = confirmDeleteCode === item.code;
                const isCodeCopied =
                  copyFeedback?.code === item.code && copyFeedback.kind === 'code';
                const isLinkCopied =
                  copyFeedback?.code === item.code && copyFeedback.kind === 'link';

                return (
                  <tr
                    key={item.code}
                    className="border-b border-[var(--border-subtle)] hover:bg-[var(--bg-surface)]/75 transition-colors"
                  >
                    <td className="py-3.5 pr-4 align-middle whitespace-nowrap">
                      <span className="font-mono text-sm font-semibold tracking-wider text-[var(--ink-heading)]">
                        {item.code}
                      </span>
                    </td>

                    <td className="py-3.5 px-3 align-middle text-sm text-[var(--ink-body)]">
                      {item.label || (
                        <span className="text-[var(--ink-subtle)]">—</span>
                      )}
                    </td>

                    <td className="py-3.5 px-3 align-middle font-mono text-xs text-[var(--ink-strong)] tabular-nums whitespace-nowrap">
                      {item.used_count} / {item.max_uses === null ? '∞' : item.max_uses}
                    </td>

                    <td className="py-3.5 px-3 align-middle">
                      <Badge tone={statusBadge.tone} size="sm" dot>
                        {statusBadge.label}
                      </Badge>
                    </td>

                    <td className="py-3.5 px-3 align-middle font-mono text-xs text-[var(--ink-muted)] tabular-nums whitespace-nowrap">
                      {formatDateTr(item.created_at)}
                    </td>

                    <td className="py-3.5 pl-3 align-middle">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleCopyCode(item.code)}
                          leftIcon={
                            isCodeCopied ? (
                              <Check className="h-3.5 w-3.5 text-[var(--semantic-success)]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )
                          }
                        >
                          {isCodeCopied ? 'Kopyalandı' : 'Kod'}
                        </Button>

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void handleCopyLink(item.code)}
                          leftIcon={
                            isLinkCopied ? (
                              <Check className="h-3.5 w-3.5 text-[var(--semantic-success)]" />
                            ) : (
                              <Link2 className="h-3.5 w-3.5" />
                            )
                          }
                        >
                          {isLinkCopied ? 'Kopyalandı' : 'Davet Linki'}
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          loading={isBusy && !isConfirmingDelete}
                          disabled={isBusy}
                          onClick={() => void handleToggleActive(item)}
                        >
                          {item.active ? 'Pasif Yap' : 'Aktif Yap'}
                        </Button>

                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1 pl-1">
                            <Button
                              variant="danger"
                              size="sm"
                              loading={isBusy}
                              onClick={() => void handleConfirmDelete(item.code)}
                            >
                              Onayla
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteCode(null)}
                            >
                              Vazgeç
                            </Button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCode(item.code)}
                            disabled={isBusy}
                            aria-label={`${item.code} kodunu sil`}
                            title="Sil"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] text-[var(--ink-muted)] hover:bg-[var(--semantic-error-bg)] hover:text-[var(--semantic-error)] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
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
