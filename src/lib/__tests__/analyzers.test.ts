import { describe, expect, it } from 'vitest';
import { generateReadableInviteCode } from '@/lib/adminRepository';
import { calculateArchetype } from '@/lib/archetypeCalculator';
import { resolveDocxColor, slugifyFilename } from '@/lib/docxExporter';
import { aggregateFormatOverview, analyzeRichText } from '@/lib/formatAnalyzer';
import { compareFormatWithRules } from '@/lib/formatComparator';
import { evaluateInviteCode, normalizeInviteCode } from '@/lib/submissionRepository';
import {
  aggregateTelemetry,
  computeWritingPaceWpm,
  formatDurationTr,
} from '@/lib/telemetryAggregator';
import type {
  AnswerDoc,
  AutoFormatReport,
  ExpectedRulesDoc,
  InviteCodeDoc,
  QuestionDoc,
} from '@/types/schema';

function makeMcqQuestion(id: string): QuestionDoc {
  return {
    id,
    order: 1,
    stage: 2,
    type: 'archetype_mcq',
    title: `Soru ${id}`,
    image_urls: [],
    options: [
      { id: 'a', text: 'Sadık', weights: { archivist: 1 } },
      { id: 'b', text: 'Dengeli', weights: { balanced: 1 } },
      { id: 'c', text: 'Lokalize', weights: { localizer: 1 } },
    ],
    active: true,
    updated_at: '2026-12-22T00:00:00Z',
  };
}

function makeAnswer(overrides: Partial<AnswerDoc>): AnswerDoc {
  return {
    question_id: 'q1',
    stage: 3,
    type: 'rich_translation',
    duration_sec: 60,
    paste_events_count: 0,
    pasted_char_count: 0,
    pasted_char_ratio: 0,
    tab_blur_count: 0,
    updated_at: '2026-12-22T00:00:00Z',
    ...overrides,
  };
}

describe('calculateArchetype', () => {
  const questions = Array.from({ length: 6 }, (_, i) => makeMcqQuestion(`q2_${i + 1}`));

  it('returns dominant archivist when archivist leads by >= 15 points', () => {
    const answers: Record<string, AnswerDoc> = {
      q2_1: makeAnswer({ question_id: 'q2_1', stage: 2, type: 'archetype_mcq', selected_option: 'a' }),
      q2_2: makeAnswer({ question_id: 'q2_2', stage: 2, type: 'archetype_mcq', selected_option: 'a' }),
      q2_3: makeAnswer({ question_id: 'q2_3', stage: 2, type: 'archetype_mcq', selected_option: 'a' }),
      q2_4: makeAnswer({ question_id: 'q2_4', stage: 2, type: 'archetype_mcq', selected_option: 'a' }),
      q2_5: makeAnswer({ question_id: 'q2_5', stage: 2, type: 'archetype_mcq', selected_option: 'b' }),
      q2_6: makeAnswer({ question_id: 'q2_6', stage: 2, type: 'archetype_mcq', selected_option: 'c' }),
    };

    const result = calculateArchetype(questions, answers);
    expect(result.primary).toBe('archivist');
    expect(result.title_tr).toBe('Arşivci (Sadık)');
    expect(result.percentages.archivist).toBe(67);
    expect(result.percentages.balanced + result.percentages.localizer + result.percentages.archivist).toBe(100);
    expect(result.ideal_genres_tr.length).toBeGreaterThan(10);
  });

  it('returns dominant localizer when localizer dominates', () => {
    const answers: Record<string, AnswerDoc> = {
      q2_1: makeAnswer({ question_id: 'q2_1', stage: 2, type: 'archetype_mcq', selected_option: 'c' }),
      q2_2: makeAnswer({ question_id: 'q2_2', stage: 2, type: 'archetype_mcq', selected_option: 'c' }),
      q2_3: makeAnswer({ question_id: 'q2_3', stage: 2, type: 'archetype_mcq', selected_option: 'c' }),
      q2_4: makeAnswer({ question_id: 'q2_4', stage: 2, type: 'archetype_mcq', selected_option: 'b' }),
    };

    const result = calculateArchetype(questions, answers);
    expect(result.primary).toBe('localizer');
    expect(result.title_tr).toBe('Lokalizatör');
    expect(result.percentages.localizer).toBe(75);
    expect(result.percentages.balanced).toBe(25);
    expect(result.percentages.archivist).toBe(0);
  });

  it('returns hybrid when gap between top two archetypes is under 15 points', () => {
    const answers: Record<string, AnswerDoc> = {
      q2_1: makeAnswer({ question_id: 'q2_1', stage: 2, type: 'archetype_mcq', selected_option: 'a' }),
      q2_2: makeAnswer({ question_id: 'q2_2', stage: 2, type: 'archetype_mcq', selected_option: 'a' }),
      q2_3: makeAnswer({ question_id: 'q2_3', stage: 2, type: 'archetype_mcq', selected_option: 'b' }),
      q2_4: makeAnswer({ question_id: 'q2_4', stage: 2, type: 'archetype_mcq', selected_option: 'b' }),
      q2_5: makeAnswer({ question_id: 'q2_5', stage: 2, type: 'archetype_mcq', selected_option: 'c' }),
    };

    const result = calculateArchetype(questions, answers);
    expect(result.primary).toBe('hybrid');
    expect(result.title_tr).toBe('Esnek / Hibrit');
    expect(result.percentages.archivist + result.percentages.balanced + result.percentages.localizer).toBe(100);
  });

  it('handles empty answers safely and sums percentages to 100', () => {
    const result = calculateArchetype(questions, {});
    expect(result.primary).toBe('hybrid');
    expect(result.percentages.archivist + result.percentages.balanced + result.percentages.localizer).toBe(100);
  });

  it('supports mixed weighted options and always sums to 100', () => {
    const weighted: QuestionDoc[] = [
      {
        id: 'w1',
        order: 1,
        stage: 2,
        type: 'archetype_mcq',
        title: 'W1',
        image_urls: [],
        options: [{ id: 'x', text: 'Karışık', weights: { balanced: 0.7, archivist: 0.3 } }],
        active: true,
        updated_at: '2026-12-22T00:00:00Z',
      },
      {
        id: 'w2',
        order: 2,
        stage: 2,
        type: 'archetype_mcq',
        title: 'W2',
        image_urls: [],
        options: [{ id: 'y', text: 'Dengeli', weights: { balanced: 1 } }],
        active: true,
        updated_at: '2026-12-22T00:00:00Z',
      },
    ];
    const answers: Record<string, AnswerDoc> = {
      w1: makeAnswer({ question_id: 'w1', stage: 2, type: 'archetype_mcq', selected_option: 'x' }),
      w2: makeAnswer({ question_id: 'w2', stage: 2, type: 'archetype_mcq', selected_option: 'y' }),
    };

    const result = calculateArchetype(weighted, answers);
    expect(result.primary).toBe('balanced');
    expect(result.title_tr).toBe('Dengeli Anlatıcı');
    expect(result.percentages.balanced).toBe(85);
    expect(result.percentages.archivist).toBe(15);
  });
});

describe('analyzeRichText', () => {
  it('treats single empty paragraph or empty JSON doc as zero blocks', () => {
    const fromHtml = analyzeRichText('<p></p>');
    expect(fromHtml.block_count).toBe(0);
    expect(fromHtml.plain_char_count).toBe(0);
    expect(fromHtml.word_count).toBe(0);
    expect(fromHtml.has_bold).toBe(false);
    expect(fromHtml.has_italic).toBe(false);
    expect(fromHtml.has_bold_italic).toBe(false);
    expect(fromHtml.colors_used).toEqual([]);
    expect(fromHtml.tags_used).toEqual([]);

    const fromJson = analyzeRichText('', {
      type: 'doc',
      content: [{ type: 'paragraph', content: [] }],
    });
    expect(fromJson.block_count).toBe(0);
    expect(fromJson.word_count).toBe(0);
  });

  it('analyzes Tiptap JSON with bold, italic, bold+italic, hex/rgb colors and tags', () => {
    const json = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Dikkat! ', marks: [{ type: 'bold' }] },
            {
              type: 'text',
              text: 'Hemen kaç',
              marks: [
                { type: 'bold' },
                { type: 'italic' },
                { type: 'textStyle', attrs: { color: 'rgb(239, 68, 68)' } },
              ],
            },
            { type: 'hardBreak' },
            {
              type: 'text',
              text: 'Fısıltı...',
              marks: [
                { type: 'italic' },
                { type: 'textStyle', attrs: { color: '#f5f2fa' } }, // varsayılan renk, yoksayılmalı
              ],
            },
          ],
        },
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: '[SFX] GÜM! [ARKA PLAN] Çıkış Kapısı [ÇN: Kelime oyunu]',
              marks: [{ type: 'textStyle', attrs: { color: '#3b82f6' } }],
            },
          ],
        },
      ],
    };

    const report = analyzeRichText('<p>ignored</p>', json);
    expect(report.block_count).toBe(3);
    expect(report.has_bold).toBe(true);
    expect(report.bold_count).toBe(1); // "Dikkat! " + "Hemen kaç" tek kesintisiz bold
    expect(report.has_italic).toBe(true);
    expect(report.italic_count).toBe(2);
    expect(report.has_bold_italic).toBe(true);
    expect(report.colors_used).toEqual(['#EF4444', '#3B82F6']);
    expect(report.tags_used).toEqual(['[SFX]', '[ARKA PLAN]', '[ÇN:]']);
    expect(report.word_count).toBe(13);
  });

  it('analyzes HTML fallback accurately including entities and rgb colors', () => {
    const html = [
      '<p><strong>Merhaba</strong> <span style="color: rgb(239, 68, 68);">Dünya</span></p>',
      '<p><em><strong>Sakın</strong> &amp; bekle</em><br><br>İkinci satır<br><span style="color: #000000; background-color: #ff0000;">Siyah</span></p>',
      '<p>[ARKA PLAN] Açık &nbsp; [ÇN:] test</p>',
    ].join('');

    const report = analyzeRichText(html);
    expect(report.block_count).toBe(5);
    expect(report.has_bold).toBe(true);
    expect(report.bold_count).toBe(2);
    expect(report.has_italic).toBe(true);
    expect(report.italic_count).toBe(1);
    expect(report.has_bold_italic).toBe(true);
    // #000000 ve background-color yoksayılmalı
    expect(report.colors_used).toEqual(['#EF4444']);
    expect(report.tags_used).toEqual(['[ARKA PLAN]', '[ÇN:]']);
  });
});

describe('aggregateFormatOverview', () => {
  it('computes rule-independent usage statistics across rich panels', () => {
    const answers: Record<string, AnswerDoc> = {
      q3_1: makeAnswer({
        question_id: 'q3_1',
        rich_text_html: '<p><strong>Hey!</strong> [SFX] ÇAT!</p>',
      }),
      q3_2: makeAnswer({
        question_id: 'q3_2',
        rich_text_html: '<p>Düz yazılmış balon.<br>İkinci balon.</p>',
      }),
      q3_3: makeAnswer({
        question_id: 'q3_3',
        rich_text_html: '<p><span style="color: #f59e0b;"><em>Büyü!</em></span></p>',
      }),
      q3_4: makeAnswer({
        question_id: 'q3_4',
        rich_text_html: '<p></p>', // boş yanıt, biçimlendirmesiz panel sayılmamalı
      }),
    };

    const overview = aggregateFormatOverview(answers, ['q3_1', 'q3_2', 'q3_3', 'q3_4']);
    expect(overview.used_bold).toBe(true);
    expect(overview.used_italic).toBe(true);
    expect(overview.used_color).toBe(true);
    expect(overview.used_tags).toEqual(['[SFX]']);
    expect(overview.total_blocks_created).toBe(4);
    expect(overview.panels_without_formatting).toBe(1);
  });
});

describe('aggregateTelemetry & helpers', () => {
  const durations = { stage1: 120, stage2: 180, stage3: 600, stage4: 300 };

  it('labels direct writing when no paste or ratio < 0.15', () => {
    const answers: Record<string, AnswerDoc> = {
      q3_1: makeAnswer({
        question_id: 'q3_1',
        paste_events_count: 1,
        pasted_char_ratio: 0.1,
        tab_blur_count: 2,
      }),
    };

    const summary = aggregateTelemetry(answers, durations);
    expect(summary.writing_integrity_label).toBe('direct');
    expect(summary.suspicion_flag).toBe(false);
    expect(summary.total_paste_events).toBe(1);
    expect(summary.total_tab_blurs).toBe(2);
  });

  it('labels minor_paste when ratio is between 0.15 and 0.45', () => {
    const answers: Record<string, AnswerDoc> = {
      q3_1: makeAnswer({
        question_id: 'q3_1',
        paste_events_count: 2,
        pasted_char_ratio: 0.28,
        tab_blur_count: 1,
      }),
    };

    const summary = aggregateTelemetry(answers, durations);
    expect(summary.writing_integrity_label).toBe('minor_paste');
    expect(summary.suspicion_flag).toBe(false);
  });

  it('labels high_paste and flags suspicion on ratio >= 0.45 or paste_events >= 5', () => {
    const byRatio = aggregateTelemetry(
      {
        q3_1: makeAnswer({ question_id: 'q3_1', paste_events_count: 1, pasted_char_ratio: 0.45 }),
      },
      durations,
    );
    expect(byRatio.writing_integrity_label).toBe('high_paste');
    expect(byRatio.suspicion_flag).toBe(true);

    const byCount = aggregateTelemetry(
      {
        q3_1: makeAnswer({ question_id: 'q3_1', paste_events_count: 5, pasted_char_ratio: 0.08 }),
      },
      durations,
    );
    expect(byCount.writing_integrity_label).toBe('high_paste');
    expect(byCount.suspicion_flag).toBe(true);
  });

  it('flags suspicion when total_tab_blurs >= 12 even for direct writing', () => {
    const summary = aggregateTelemetry(
      {
        q3_1: makeAnswer({ question_id: 'q3_1', tab_blur_count: 7 }),
        q3_2: makeAnswer({ question_id: 'q3_2', tab_blur_count: 5 }),
      },
      durations,
    );
    expect(summary.writing_integrity_label).toBe('direct');
    expect(summary.total_tab_blurs).toBe(12);
    expect(summary.suspicion_flag).toBe(true);
  });

  it('formats durations in natural Turkish and computes WPM', () => {
    expect(formatDurationTr(45)).toBe('45 sn');
    expect(formatDurationTr(14 * 60 + 32)).toBe('14 dk 32 sn');
    expect(formatDurationTr(180)).toBe('3 dk');
    expect(formatDurationTr(3720)).toBe('1 sa 2 dk');

    const wpm = computeWritingPaceWpm(
      {
        q2_1: makeAnswer({ question_id: 'q2_1', stage: 2, type: 'archetype_mcq', selected_option: 'a' }),
        q3_1: makeAnswer({
          question_id: 'q3_1',
          rich_text_html: '<p>Bir iki üç dört beş altı yedi sekiz dokuz on.</p>',
        }),
      },
      30,
    );
    expect(wpm).toBe(20);
    expect(computeWritingPaceWpm({}, 0)).toBe(0);
  });
});

describe('compareFormatWithRules', () => {
  const baseRules: ExpectedRulesDoc = {
    question_id: 'q3_1',
    expected_block_count: 3,
    block_tolerance: 0,
    requires_bold: true,
    requires_italic: true,
    requires_bold_italic: true,
    expected_colors: ['#EF4444'],
    expected_tags: ['[SFX]', '[ÇN:]'],
    has_background_text: true,
    has_omission_trap: false,
    has_visual_context_trap: false,
  };

  const fullReport: AutoFormatReport = {
    block_count: 3,
    plain_char_count: 120,
    word_count: 20,
    has_bold: true,
    bold_count: 2,
    has_italic: true,
    italic_count: 1,
    has_bold_italic: true,
    colors_used: ['#ef4444'],
    tags_used: ['[SFX]', '[ARKA PLAN]', '[ÇN:]'],
  };

  it('returns empty diagnostics when rules are absent', () => {
    const audit = compareFormatWithRules(fullReport, undefined, true);
    expect(audit.diagnostics).toEqual([]);
    expect(audit.has_errors).toBe(false);
    expect(audit.has_warnings).toBe(false);
  });

  it('returns single ok diagnostic when answer satisfies all rules', () => {
    const audit = compareFormatWithRules(fullReport, baseRules, true);
    expect(audit.question_id).toBe('q3_1');
    expect(audit.has_errors).toBe(false);
    expect(audit.has_warnings).toBe(false);
    expect(audit.diagnostics).toHaveLength(1);
    expect(audit.diagnostics[0].severity).toBe('ok');
    expect(audit.diagnostics[0].detail).toBe('Beklenen format kurallarıyla uyumlu');
  });

  it('flags error for missing blocks and warning for excess blocks outside tolerance', () => {
    const lowAudit = compareFormatWithRules(
      { ...fullReport, block_count: 1 },
      { ...baseRules, block_tolerance: 1 },
      true,
    );
    expect(lowAudit.has_errors).toBe(true);
    expect(
      lowAudit.diagnostics.some(
        (d) => d.severity === 'error' && d.detail.includes('3 yerine 1 blok yazılmış'),
      ),
    ).toBe(true);

    const highAudit = compareFormatWithRules(
      { ...fullReport, block_count: 5 },
      { ...baseRules, block_tolerance: 1 },
      true,
    );
    expect(highAudit.has_errors).toBe(false);
    expect(highAudit.has_warnings).toBe(true);
    expect(highAudit.diagnostics.some((d) => d.id === 'block-count-high')).toBe(true);

    const withinTolerance = compareFormatWithRules(
      { ...fullReport, block_count: 2 },
      { ...baseRules, block_tolerance: 1 },
      true,
    );
    expect(withinTolerance.has_errors).toBe(false);
    expect(withinTolerance.has_warnings).toBe(false);
  });

  it('flags missing bold, italic, bold-italic and colors without tag warnings', () => {
    const emptyReport: AutoFormatReport = {
      block_count: 3,
      plain_char_count: 80,
      word_count: 12,
      has_bold: false,
      bold_count: 0,
      has_italic: false,
      italic_count: 0,
      has_bold_italic: false,
      colors_used: ['#3B82F6'],
      tags_used: [],
    };

    const audit = compareFormatWithRules(emptyReport, baseRules, true);
    expect(audit.has_errors).toBe(true);
    expect(audit.has_warnings).toBe(true);

    const details = audit.diagnostics.map((d) => d.detail);
    expect(details).toContain('Kalın (Bold) vurgu hiç kullanılmamış');
    expect(details).toContain('İtalik vurgu hiç kullanılmamış');
    expect(details).toContain('Kalın-İtalik vurgu tespit edilmedi');
    expect(details).toContain('Beklenen renk (#EF4444) kullanılmamış');
    expect(details.some((d) => d.includes('[SFX]'))).toBe(false);
    expect(details.some((d) => d.includes('[ÇN:]'))).toBe(false);
    expect(details.some((d) => d.includes('[ARKA PLAN]'))).toBe(false);
  });

  it('ignores legacy expected_tags and has_background_text tag checks', () => {
    const audit = compareFormatWithRules(
      { ...fullReport, tags_used: [] },
      {
        ...baseRules,
        expected_tags: ['[SFX]', '[ARKA PLAN]', '[ÇN:]'],
        has_background_text: true,
      },
      true,
    );
    expect(audit.has_errors).toBe(false);
    expect(audit.has_warnings).toBe(false);
    expect(audit.diagnostics).toHaveLength(1);
    expect(audit.diagnostics[0].severity).toBe('ok');
  });
});

describe('invite codes normalization & validation', () => {
  it('generates readable invite codes matching KCR-000-000 format', () => {
    for (let i = 0; i < 20; i += 1) {
      expect(generateReadableInviteCode()).toMatch(/^KCR-\d{3}-\d{3}$/);
    }
  });
  const activeInvite: InviteCodeDoc = {
    code: 'CR-8K4M-2P9X',
    label: 'Ahmet Y.',
    max_uses: 2,
    used_count: 1,
    active: true,
    created_by: 'admin_1',
    created_at: '2026-12-22T00:00:00Z',
    used_submission_ids: ['sub_1'],
  };

  it('normalizes whitespace and casing', () => {
    expect(normalizeInviteCode('  cr-8k4m- 2p9x ')).toBe('CR-8K4M-2P9X');
    expect(normalizeInviteCode('')).toBe('');
  });

  it('rejects empty, unknown, inactive and exhausted invite codes with Turkish reasons', () => {
    const empty = evaluateInviteCode('   ', activeInvite);
    expect(empty.valid).toBe(false);
    expect(empty.reason).toBeTruthy();

    const missing = evaluateInviteCode('CR-9999-XXXX', null);
    expect(missing.valid).toBe(false);
    expect(missing.reason).toContain('Geçersiz');

    const inactive = evaluateInviteCode('CR-8K4M-2P9X', { ...activeInvite, active: false });
    expect(inactive.valid).toBe(false);
    expect(inactive.reason).toContain('pasif');

    const exhausted = evaluateInviteCode('CR-8K4M-2P9X', { ...activeInvite, used_count: 2 });
    expect(exhausted.valid).toBe(false);
    expect(exhausted.reason).toContain('limit');
  });

  it('accepts active invite with remaining uses or unlimited max_uses', () => {
    const limited = evaluateInviteCode('cr-8k4m-2p9x', activeInvite);
    expect(limited.valid).toBe(true);
    expect(limited.code?.code).toBe('CR-8K4M-2P9X');

    const unlimited = evaluateInviteCode('CR-8K4M-2P9X', {
      ...activeInvite,
      max_uses: null,
      used_count: 99,
    });
    expect(unlimited.valid).toBe(true);
  });
});

describe('docxExporter helpers', () => {
  it('maps dark theme default #F5F2FA and undefined colors to Word black 000000', () => {
    expect(resolveDocxColor(undefined)).toBe('000000');
    expect(resolveDocxColor('#F5F2FA')).toBe('000000');
    expect(resolveDocxColor('#f5f2fa')).toBe('000000');
    expect(resolveDocxColor('#ef4444')).toBe('EF4444');
    expect(resolveDocxColor('rgb(59, 130, 246)')).toBe('3B82F6');
  });

  it('creates Turkish-safe filename slugs', () => {
    expect(slugifyFilename('Çevirmen Şövalye İğnesi')).toBe('cevirmen-sovalye-ignesi');
    expect(slugifyFilename('   ')).toBe('aday');
  });
});
