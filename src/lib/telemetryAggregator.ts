import type { AnswerDoc, TelemetrySummary } from '@/types/schema';
import { analyzeRichText } from '@/lib/formatAnalyzer';

export interface StageDurations {
  stage1: number;
  stage2: number;
  stage3: number;
  stage4: number;
}

function clampNonNegativeInt(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.round(value);
}

function clampRatio(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }
  if (value >= 1) {
    return 1;
  }
  return Number(value.toFixed(4));
}

/**
 * Soru bazlı telemetri verilerini sınav geneli özetine dönüştürür.
 * - `'high_paste'`: `max_pasted_char_ratio >= 0.45` veya `total_paste_events >= 5`
 * - `'minor_paste'`: `max_pasted_char_ratio >= 0.15 && max_pasted_char_ratio < 0.45`
 * - `'direct'`: `total_paste_events === 0` veya `max_pasted_char_ratio < 0.15`
 * - `suspicion_flag`: `writing_integrity_label === 'high_paste' || total_tab_blurs >= 12`
 */
export function aggregateTelemetry(
  answers: Record<string, AnswerDoc>,
  stageDurations: StageDurations,
): TelemetrySummary {
  const answerList = Object.values(answers);

  let totalPasteEvents = 0;
  let totalTabBlurs = 0;
  let maxRatio = 0;
  const ratioSamples: number[] = [];

  for (const answer of answerList) {
    const pasteCount = clampNonNegativeInt(answer.paste_events_count ?? 0);
    const blurCount = clampNonNegativeInt(answer.tab_blur_count ?? 0);
    const ratio = clampRatio(answer.pasted_char_ratio ?? 0);

    totalPasteEvents += pasteCount;
    totalTabBlurs += blurCount;
    if (ratio > maxRatio) {
      maxRatio = ratio;
    }

    if (answer.type !== 'archetype_mcq' || ratio > 0) {
      ratioSamples.push(ratio);
    }
  }

  const avgRatio =
    ratioSamples.length > 0
      ? clampRatio(ratioSamples.reduce((sum, r) => sum + r, 0) / ratioSamples.length)
      : 0;

  let writingIntegrityLabel: TelemetrySummary['writing_integrity_label'] = 'direct';
  if (maxRatio >= 0.45 || totalPasteEvents >= 5) {
    writingIntegrityLabel = 'high_paste';
  } else if (totalPasteEvents > 0 && maxRatio >= 0.15) {
    writingIntegrityLabel = 'minor_paste';
  } else {
    writingIntegrityLabel = 'direct';
  }

  const suspicionFlag = writingIntegrityLabel === 'high_paste' || totalTabBlurs >= 12;

  return {
    total_paste_events: totalPasteEvents,
    max_pasted_char_ratio: maxRatio,
    avg_pasted_char_ratio: avgRatio,
    total_tab_blurs: totalTabBlurs,
    writing_integrity_label: writingIntegrityLabel,
    suspicion_flag: suspicionFlag,
    stage_durations_sec: {
      stage1: clampNonNegativeInt(stageDurations.stage1),
      stage2: clampNonNegativeInt(stageDurations.stage2),
      stage3: clampNonNegativeInt(stageDurations.stage3),
      stage4: clampNonNegativeInt(stageDurations.stage4),
    },
  };
}

/**
 * Saniye değerini doğal Türkçe süre metnine çevirir (örn. "14 dk 32 sn").
 */
export function formatDurationTr(seconds: number): string {
  const total = clampNonNegativeInt(seconds);
  if (total < 60) {
    return `${total} sn`;
  }

  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainingSeconds = total % 60;

  if (hours > 0) {
    return minutes > 0 ? `${hours} sa ${minutes} dk` : `${hours} sa`;
  }
  return remainingSeconds > 0 ? `${minutes} dk ${remainingSeconds} sn` : `${minutes} dk`;
}

/**
 * Zengin metin sorularındaki toplam kelime sayısını süreye bölerek yazım temposunu (WPM) hesaplar.
 */
export function computeWritingPaceWpm(
  answers: Record<string, AnswerDoc>,
  totalRichDurationSec: number,
): number {
  if (!Number.isFinite(totalRichDurationSec) || totalRichDurationSec <= 0) {
    return 0;
  }

  let totalWords = 0;
  for (const answer of Object.values(answers)) {
    if (answer.type === 'archetype_mcq') {
      continue;
    }
    const report =
      answer.auto_format_report ??
      analyzeRichText(answer.rich_text_html ?? '', answer.rich_text_json);
    totalWords += report.word_count;
  }

  if (totalWords <= 0) {
    return 0;
  }
  return Math.round(totalWords / (totalRichDurationSec / 60));
}
