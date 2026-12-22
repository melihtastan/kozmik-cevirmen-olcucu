import { useMemo } from 'react';
import DOMPurify from 'dompurify';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  EyeOff,
  Lock,
} from 'lucide-react';
import { Badge } from '@/components/ui';
import { analyzeRichText, normalizeColorToHex } from '@/lib/formatAnalyzer';
import { compareFormatWithRules } from '@/lib/formatComparator';
import type { AnswerDoc, ExpectedRulesDoc, FormatDiagnostic } from '@/types/schema';

const DEFAULT_INVISIBLE_HEXES = new Set(['#000000', '#0A0A0A', '#111111', '#13101B']);
const HIGH_CONTRAST_DEFAULT_HEX = '#F5F2FA';

/**
 * Adayın zengin metin HTML çıktısını XSS'e karşı DOMPurify ile temizler
 * ve yalnızca izin verilen biçimlendirme etiketleri ile güvenli `color`
 * stilini bırakır. Koyu temada görünmez siyah rengi yüksek kontrastlı
 * varsayılan metin rengine dönüştürür.
 */
export function sanitizeCandidateHtml(rawHtml: string | undefined): {
  html: string;
  hasText: boolean;
} {
  if (!rawHtml || !rawHtml.trim()) {
    return { html: '', hasText: false };
  }

  const purified = DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS: ['p', 'br', 'strong', 'b', 'em', 'i', 'span'],
    ALLOWED_ATTR: ['style'],
  });

  if (typeof document === 'undefined') {
    const plain = purified.replace(/<[^>]+>/g, '').trim();
    return { html: purified, hasText: plain.length > 0 };
  }

  const template = document.createElement('template');
  template.innerHTML = purified;

  const styledNodes = template.content.querySelectorAll('[style]');
  styledNodes.forEach((node) => {
    const el = node as HTMLElement;
    const rawColor = el.style.color;
    el.removeAttribute('style');

    if (!rawColor) {
      return;
    }

    const normalized = normalizeColorToHex(rawColor);
    if (!normalized || DEFAULT_INVISIBLE_HEXES.has(normalized)) {
      el.style.color = HIGH_CONTRAST_DEFAULT_HEX;
      return;
    }

    el.style.color = normalized;
  });

  const plainText = (template.content.textContent ?? '').replace(/\u00a0/g, ' ').trim();
  if (!plainText) {
    return { html: '', hasText: false };
  }

  return { html: template.innerHTML, hasText: true };
}

export interface SanitizedRichTextProps {
  html?: string;
  className?: string;
  emptyLabel?: string;
  compact?: boolean;
}

export function SanitizedRichText({
  html,
  className = '',
  emptyLabel = 'Bu soru için henüz yanıt girilmemiş.',
  compact = false,
}: SanitizedRichTextProps) {
  const sanitized = useMemo(() => sanitizeCandidateHtml(html), [html]);

  if (!sanitized.hasText) {
    return (
      <p
        className={[
          'm-0 italic text-[var(--ink-subtle)]',
          compact ? 'text-xs' : 'text-sm',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {emptyLabel}
      </p>
    );
  }

  return (
    <div
      className={[
        'ProseMirror !min-h-0 !p-0 text-[var(--ink-heading)]',
        compact ? '!text-[0.875rem] !leading-[1.58]' : '!text-[0.95rem] !leading-[1.68]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      // DOMPurify + güvenli renk filtresi ile temizlenmiş çıktı
      dangerouslySetInnerHTML={{ __html: sanitized.html }}
    />
  );
}

function DiagnosticIcon({ severity }: { severity: FormatDiagnostic['severity'] }) {
  if (severity === 'error') {
    return <AlertOctagon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
  if (severity === 'warning') {
    return <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
  return <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
}

function severityToTone(severity: FormatDiagnostic['severity']) {
  if (severity === 'error') return 'danger' as const;
  if (severity === 'warning') return 'warning' as const;
  return 'success' as const;
}

export interface FormatDiagnosticsPanelProps {
  answer?: AnswerDoc;
  rules?: ExpectedRulesDoc;
  compact?: boolean;
  className?: string;
}

export function FormatDiagnosticsPanel({
  answer,
  rules,
  compact = false,
  className = '',
}: FormatDiagnosticsPanelProps) {
  const effectiveReport = useMemo(() => {
    if (answer?.auto_format_report) {
      return answer.auto_format_report;
    }
    if (answer?.rich_text_html || answer?.rich_text_json) {
      return analyzeRichText(answer.rich_text_html ?? '', answer.rich_text_json);
    }
    return undefined;
  }, [answer]);

  const plainHasContent = (effectiveReport?.plain_char_count ?? 0) > 0;

  const audit = useMemo(
    () => compareFormatWithRules(effectiveReport, rules, plainHasContent),
    [effectiveReport, rules, plainHasContent],
  );

  const hasRules = Boolean(rules);
  const trapLabels: string[] = [];
  if (rules?.has_omission_trap) trapLabels.push('Atlama Tuzağı');
  if (rules?.has_visual_context_trap) trapLabels.push('Görsel Bağlam Tuzağı');
  if (rules?.has_background_text) trapLabels.push('Arka Plan Metni');

  if (compact) {
    return (
      <div className={['flex flex-col gap-1.5', className].filter(Boolean).join(' ')}>
        {hasRules ? (
          <div className="flex flex-wrap gap-1.5">
            {audit.diagnostics.map((diag) => (
              <Badge
                key={diag.id}
                tone={severityToTone(diag.severity)}
                size="sm"
                title={diag.detail}
                icon={<DiagnosticIcon severity={diag.severity} />}
                className="max-w-full normal-case tracking-normal font-medium"
              >
                <span className="truncate">{diag.label}</span>
              </Badge>
            ))}
          </div>
        ) : (
          <span className="text-[11px] text-[var(--ink-subtle)]">
            Kural tanımlanmamış · {effectiveReport?.block_count ?? 0} blok
          </span>
        )}

        {rules?.internal_checklist_note && (
          <p className="m-0 flex items-start gap-1.5 text-[11px] leading-snug text-[var(--ink-muted)]">
            <Lock className="mt-0.5 h-3 w-3 shrink-0 text-[var(--ink-subtle)]" aria-hidden="true" />
            <span className="line-clamp-2">{rules.internal_checklist_note}</span>
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      className={[
        'border-t border-[var(--border-subtle)] pt-3.5',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="nav-label-upper text-[var(--ink-muted)]">
            Format Denetçisi
          </span>
          {hasRules && (
            <Badge
              tone={audit.has_errors ? 'danger' : audit.has_warnings ? 'warning' : 'success'}
              size="sm"
            >
              {audit.has_errors
                ? 'Kritik Eksik'
                : audit.has_warnings
                  ? 'Uyarı Var'
                  : 'Uyumlu'}
            </Badge>
          )}
        </div>

        {/* Algılanan özet metrikler */}
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
          <span>
            Blok:{' '}
            <strong className="text-[var(--ink-strong)]">
              {effectiveReport?.block_count ?? 0}
              {rules && rules.expected_block_count > 0
                ? ` / ${rules.expected_block_count}`
                : ''}
            </strong>
          </span>
          {effectiveReport?.has_bold && (
            <span className="text-[var(--ink-strong)]">K</span>
          )}
          {effectiveReport?.has_italic && (
            <span className="italic text-[var(--ink-strong)]">İ</span>
          )}
          {effectiveReport?.colors_used && effectiveReport.colors_used.length > 0 && (
            <span className="inline-flex items-center gap-1">
              {effectiveReport.colors_used.map((hex) => (
                <span
                  key={hex}
                  title={`Kullanılan renk: ${hex}`}
                  className="inline-block h-2.5 w-2.5 rounded-full border border-white/25"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </span>
          )}
        </div>
      </div>

      {/* Teşhis Listesi */}
      {hasRules ? (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {audit.diagnostics.map((diag) => {
            const rowClasses =
              diag.severity === 'error'
                ? 'border-[var(--semantic-error)]/30 bg-[var(--semantic-error-bg)] text-[var(--semantic-error)]'
                : diag.severity === 'warning'
                  ? 'border-[var(--semantic-warning)]/30 bg-[var(--semantic-warning-bg)] text-[var(--semantic-warning)]'
                  : 'border-[var(--semantic-success)]/30 bg-[var(--semantic-success-bg)] text-[var(--semantic-success)]';

            return (
              <li
                key={diag.id}
                className={[
                  'flex items-start gap-2 rounded-[var(--radius-control)] border px-3 py-1.5 text-xs leading-snug',
                  rowClasses,
                ].join(' ')}
              >
                <span className="mt-0.5">
                  <DiagnosticIcon severity={diag.severity} />
                </span>
                <span className="text-[var(--ink-heading)]">
                  <strong className="font-semibold text-current">{diag.label}:</strong>{' '}
                  <span className="text-[var(--ink-strong)]">{diag.detail}</span>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="m-0 text-xs text-[var(--ink-muted)]">
          Bu soru için beklenen format kuralı tanımlanmamış. Otomatik karşılaştırma
          için Soru Yönetimi (CMS) ekranından kural ekleyebilirsiniz.
        </p>
      )}

      {/* Admin'e özel tuzak etiketleri */}
      {trapLabels.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ink-muted)]">
            <EyeOff className="h-3 w-3" aria-hidden="true" />
            Beklenen tuzak/işaretler:
          </span>
          {trapLabels.map((label) => (
            <Badge key={label} tone="neutral" size="sm" className="normal-case tracking-normal">
              {label}
            </Badge>
          ))}
        </div>
      )}

      {/* Admin-only kontrol notu */}
      {rules?.internal_checklist_note && (
        <div className="mt-2.5 flex items-start gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-well)] px-3 py-2 text-xs leading-relaxed text-[var(--ink-body)]">
          <Lock
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-subtle)]"
            aria-hidden="true"
          />
          <div>
            <span className="font-semibold text-[var(--ink-muted)]">
              Yalnızca Yönetici Notu:{' '}
            </span>
            <span>{rules.internal_checklist_note}</span>
          </div>
        </div>
      )}
    </div>
  );
}
