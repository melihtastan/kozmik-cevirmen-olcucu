import { normalizeColorToHex } from '@/lib/formatAnalyzer';
import type {
  AutoFormatReport,
  ExpectedRulesDoc,
  FormatDiagnostic,
  QuestionFormatAudit,
} from '@/types/schema';

function canonicalColor(raw: string): string {
  const normalized = normalizeColorToHex(raw);
  if (normalized) {
    return normalized;
  }
  return raw.trim().toUpperCase();
}

/**
 * Adayın otomatik format raporunu admin'e özel `ExpectedRulesDoc` ile karşılaştırır
 * ve yarı otomatik teşhis rozetlerini üretir.
 */
export function compareFormatWithRules(
  report: AutoFormatReport | undefined,
  rules: ExpectedRulesDoc | undefined,
  plainHasContent: boolean,
): QuestionFormatAudit {
  if (!rules) {
    return {
      question_id: '',
      diagnostics: [],
      has_errors: false,
      has_warnings: false,
    };
  }

  const effectiveReport: AutoFormatReport = report ?? {
    block_count: 0,
    plain_char_count: plainHasContent ? 1 : 0,
    word_count: 0,
    has_bold: false,
    bold_count: 0,
    has_italic: false,
    italic_count: 0,
    has_bold_italic: false,
    colors_used: [],
    tags_used: [],
  };

  const diagnostics: FormatDiagnostic[] = [];

  // 1. Blok sayısı kontrolü (tolerans dahil)
  const expectedBlocks = Math.max(0, Math.round(rules.expected_block_count));
  const tolerance = Math.max(0, Math.round(rules.block_tolerance ?? 0));
  const actualBlocks = Math.max(0, Math.round(effectiveReport.block_count));

  if (expectedBlocks > 0) {
    if (actualBlocks < expectedBlocks - tolerance) {
      diagnostics.push({
        id: 'block-count-low',
        severity: 'error',
        label: 'Blok sayısı eksik',
        detail: `${expectedBlocks} yerine ${actualBlocks} blok yazılmış — atlama riski!`,
      });
    } else if (actualBlocks > expectedBlocks + tolerance) {
      diagnostics.push({
        id: 'block-count-high',
        severity: 'warning',
        label: 'Blok sayısı fazla',
        detail: `Beklenen ${expectedBlocks} (tolerans ±${tolerance}) yerine ${actualBlocks} blok yazılmış.`,
      });
    }
  }

  // 2. Tipografik vurgular
  if (rules.requires_bold && !effectiveReport.has_bold) {
    diagnostics.push({
      id: 'missing-bold',
      severity: 'warning',
      label: 'Kalın vurgu yok',
      detail: 'Kalın (Bold) vurgu hiç kullanılmamış',
    });
  }

  if (rules.requires_italic && !effectiveReport.has_italic) {
    diagnostics.push({
      id: 'missing-italic',
      severity: 'warning',
      label: 'İtalik vurgu yok',
      detail: 'İtalik vurgu hiç kullanılmamış',
    });
  }

  if (rules.requires_bold_italic && !effectiveReport.has_bold_italic) {
    diagnostics.push({
      id: 'missing-bold-italic',
      severity: 'warning',
      label: 'Kalın-İtalik vurgu yok',
      detail: 'Kalın-İtalik vurgu tespit edilmedi',
    });
  }

  // 3. Beklenen renkler
  const usedColors = new Set(effectiveReport.colors_used.map(canonicalColor));
  for (const rawColor of rules.expected_colors ?? []) {
    const color = canonicalColor(rawColor);
    if (!color) {
      continue;
    }
    if (!usedColors.has(color)) {
      diagnostics.push({
        id: `missing-color-${color}`,
        severity: 'error',
        label: `Eksik renk: ${color}`,
        detail: `Beklenen renk (${color}) kullanılmamış`,
      });
    }
  }

  if (diagnostics.length === 0) {
    diagnostics.push({
      id: 'format-ok',
      severity: 'ok',
      label: 'Kurallarla uyumlu',
      detail: 'Beklenen format kurallarıyla uyumlu',
    });
  }

  return {
    question_id: rules.question_id,
    diagnostics,
    has_errors: diagnostics.some((d) => d.severity === 'error'),
    has_warnings: diagnostics.some((d) => d.severity === 'warning'),
  };
}
