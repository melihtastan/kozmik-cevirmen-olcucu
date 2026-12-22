import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import { saveAs } from 'file-saver';
import { normalizeColorToHex } from '@/lib/formatAnalyzer';
import { formatDurationTr } from '@/lib/telemetryAggregator';
import type { AnswerDoc, QuestionDoc, ReviewDoc, SubmissionDoc } from '@/types/schema';

interface StyledSegment {
  text: string;
  bold: boolean;
  italic: boolean;
  color: string | null;
}

interface TiptapMark {
  type?: string;
  attrs?: Record<string, unknown>;
}

interface TiptapNode {
  type?: string;
  text?: string;
  marks?: TiptapMark[];
  content?: TiptapNode[];
}

interface StyleFrame {
  tag: string;
  bold: boolean;
  italic: boolean;
  color: string | null;
}

const BLOCK_TAGS = new Set(['p', 'div', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote']);
const WORD_BLACK = '000000';

/**
 * Koyu tema varsayılanı (#F5F2FA) veya tanımsız renkleri Word için gerçek siyaha (#000000) çevirir.
 * Çıktıda `#` işareti yer almaz (docx paketi `EF4444` formatını bekler).
 */
export function resolveDocxColor(rawColor: string | null | undefined): string {
  if (!rawColor) {
    return WORD_BLACK;
  }
  const normalized = normalizeColorToHex(rawColor);
  if (!normalized) {
    return WORD_BLACK;
  }
  const hex = normalized.replace('#', '').toUpperCase();
  if (!hex || hex === 'F5F2FA' || hex === '000000') {
    return WORD_BLACK;
  }
  return hex;
}

/**
 * Türkçe karakterleri dosya adı dostu slug'a çevirir.
 */
export function slugifyFilename(value: string): string {
  const trMap: Record<string, string> = {
    ç: 'c',
    Ç: 'c',
    ğ: 'g',
    Ğ: 'g',
    ı: 'i',
    İ: 'i',
    ö: 'o',
    Ö: 'o',
    ş: 's',
    Ş: 's',
    ü: 'u',
    Ü: 'u',
  };
  const ascii = value
    .split('')
    .map((ch) => trMap[ch] ?? ch)
    .join('')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return ascii || 'aday';
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function extractColorFromAttrs(attrString: string): string | null {
  const styleMatch = attrString.match(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  if (styleMatch) {
    const styleText = styleMatch[1] ?? styleMatch[2] ?? styleMatch[3] ?? '';
    const colorProp = styleText.match(/(?:^|;)\s*color\s*:\s*([^;]+)/i);
    if (colorProp) {
      return normalizeColorToHex(colorProp[1]);
    }
  }
  const fontColorMatch = attrString.match(/\bcolor\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
  if (fontColorMatch) {
    return normalizeColorToHex(fontColorMatch[1] ?? fontColorMatch[2] ?? fontColorMatch[3] ?? '');
  }
  return null;
}

function collectTiptapParagraphs(json: Record<string, unknown>): StyledSegment[][] {
  const paragraphs: StyledSegment[][] = [];
  let current: StyledSegment[] = [];

  const flush = () => {
    if (current.length > 0) {
      paragraphs.push(current);
      current = [];
    }
  };

  const walk = (node: TiptapNode) => {
    if (!node || typeof node !== 'object') {
      return;
    }

    if (node.type === 'hardBreak') {
      flush();
      return;
    }

    if (node.type === 'text' && typeof node.text === 'string') {
      let bold = false;
      let italic = false;
      let color: string | null = null;

      if (Array.isArray(node.marks)) {
        for (const mark of node.marks) {
          if (mark.type === 'bold') {
            bold = true;
          } else if (mark.type === 'italic') {
            italic = true;
          } else if (mark.type === 'textStyle' && typeof mark.attrs?.color === 'string') {
            color = normalizeColorToHex(mark.attrs.color);
          }
        }
      }

      current.push({ text: node.text, bold, italic, color });
      return;
    }

    const isContainer =
      node.type === 'paragraph' ||
      node.type === 'heading' ||
      node.type === 'blockquote' ||
      node.type === 'listItem';

    if (isContainer) {
      flush();
    }
    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        walk(child);
      }
    }
    if (isContainer) {
      flush();
    }
  };

  walk(json as TiptapNode);
  flush();
  return paragraphs;
}

function collectHtmlParagraphs(html: string): StyledSegment[][] {
  const sanitized = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');

  const paragraphs: StyledSegment[][] = [];
  let current: StyledSegment[] = [];
  const stack: StyleFrame[] = [];

  const flush = () => {
    if (current.length > 0) {
      paragraphs.push(current);
      current = [];
    }
  };

  const getActiveStyle = () => {
    let bold = false;
    let italic = false;
    let color: string | null = null;
    for (const frame of stack) {
      if (frame.bold) bold = true;
      if (frame.italic) italic = true;
      if (frame.color) color = frame.color;
    }
    return { bold, italic, color };
  };

  const tokenRegex = /(<\/?[a-zA-Z][^>]*>)|([^<]+)/g;
  let match: RegExpExecArray | null = tokenRegex.exec(sanitized);

  while (match !== null) {
    const tagToken = match[1];
    const textToken = match[2];

    if (textToken !== undefined) {
      const decoded = decodeHtmlEntities(textToken);
      if (decoded.length > 0) {
        current.push({ text: decoded, ...getActiveStyle() });
      }
    } else if (tagToken) {
      const isClosing = tagToken.startsWith('</');
      const isSelfClosing = tagToken.endsWith('/>');
      const nameMatch = tagToken.match(/^<\/?\s*([a-zA-Z0-9]+)/);
      const tagName = nameMatch ? nameMatch[1].toLowerCase() : '';

      if (tagName === 'br') {
        flush();
      } else if (isClosing) {
        if (BLOCK_TAGS.has(tagName)) {
          flush();
        }
        for (let i = stack.length - 1; i >= 0; i -= 1) {
          if (stack[i].tag === tagName) {
            stack.splice(i);
            break;
          }
        }
      } else {
        if (BLOCK_TAGS.has(tagName)) {
          flush();
        }
        if (!isSelfClosing) {
          const attrs = tagToken.slice(tagName.length + 1, -1);
          stack.push({
            tag: tagName,
            bold: tagName === 'strong' || tagName === 'b',
            italic: tagName === 'em' || tagName === 'i',
            color: extractColorFromAttrs(attrs),
          });
        }
      }
    }

    match = tokenRegex.exec(sanitized);
  }

  flush();
  return paragraphs;
}

function answerToDocxParagraphs(answer: AnswerDoc | undefined): Paragraph[] {
  if (!answer) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: '(Yanıt girilmedi)',
            italics: true,
            color: '666666',
          }),
        ],
        spacing: { after: 160 },
      }),
    ];
  }

  const blocks =
    answer.rich_text_json &&
    typeof answer.rich_text_json === 'object' &&
    Array.isArray(answer.rich_text_json.content)
      ? collectTiptapParagraphs(answer.rich_text_json)
      : collectHtmlParagraphs(answer.rich_text_html ?? '');

  const nonEmptyBlocks = blocks.filter((runs) => runs.some((r) => r.text.length > 0));
  if (nonEmptyBlocks.length === 0) {
    return [
      new Paragraph({
        children: [
          new TextRun({
            text: '(Yanıt boş bırakıldı)',
            italics: true,
            color: '666666',
          }),
        ],
        spacing: { after: 160 },
      }),
    ];
  }

  return nonEmptyBlocks.map(
    (runs) =>
      new Paragraph({
        children: runs.map(
          (run) =>
            new TextRun({
              text: run.text,
              bold: run.bold,
              italics: run.italic,
              color: resolveDocxColor(run.color),
            }),
        ),
        spacing: { after: 120 },
      }),
  );
}

function makeMetaLine(label: string, value: string): Paragraph {
  return new Paragraph({
    children: [
      new TextRun({ text: `${label}: `, bold: true, color: WORD_BLACK }),
      new TextRun({ text: value, color: WORD_BLACK }),
    ],
    spacing: { after: 80 },
  });
}

function makeDividerParagraph(): Paragraph {
  return new Paragraph({
    border: {
      bottom: {
        color: 'CBD5E1',
        space: 6,
        style: BorderStyle.SINGLE,
        size: 6,
      },
    },
    spacing: { before: 120, after: 200 },
  });
}

export interface ExportDocxParams {
  submission: SubmissionDoc;
  answers: Record<string, AnswerDoc>;
  questions: QuestionDoc[];
  review?: ReviewDoc | null;
}

/**
 * Adayın Bölüm 3 ve Bölüm 4 zengin metin çevirilerini Bold/İtalik/Renk formatlarını koruyarak
 * temiz bir Word (.docx) dosyası olarak indirir.
 */
export async function exportSubmissionToDocx(params: ExportDocxParams): Promise<void> {
  const { submission, answers, questions, review } = params;
  const profile = submission.candidate_profile;
  const tier = review?.assigned_tier ?? submission.assigned_tier;
  const craftScore = review?.document_craft_score ?? submission.document_craft_score;

  const children: Paragraph[] = [
    new Paragraph({
      text: 'Çizgi Roman Çevirmen Değerlendirme Raporu',
      heading: HeadingLevel.TITLE,
      alignment: AlignmentType.LEFT,
      spacing: { after: 160 },
    }),
    makeMetaLine('Aday Adı', profile.full_name || '—'),
    makeMetaLine('Mahlas', profile.nickname || '—'),
    makeMetaLine('Davet Kodu', submission.invite_code || '—'),
    makeMetaLine('Arketip', submission.archetype_result?.title_tr || 'Henüz hesaplanmadı'),
    makeMetaLine('Toplam Süre', formatDurationTr(submission.total_duration_sec)),
  ];

  if (tier !== undefined) {
    children.push(makeMetaLine('Atanan Seviye (Tier)', `Tier ${tier}`));
  }
  if (craftScore !== undefined) {
    children.push(makeMetaLine('Doküman Özeni Skoru', `${craftScore} / 5`));
  }

  children.push(makeDividerParagraph());

  const richQuestions = [...questions]
    .filter((q) => q.stage === 3 || q.stage === 4)
    .sort((a, b) => {
      if (a.stage !== b.stage) {
        return a.stage - b.stage;
      }
      return a.order - b.order;
    });

  let currentStage: number | null = null;

  for (const question of richQuestions) {
    if (question.stage !== currentStage) {
      currentStage = question.stage;
      children.push(
        new Paragraph({
          text:
            currentStage === 3
              ? 'Bölüm 3 — Zengin Metin Çeviri Görevleri'
              : 'Bölüm 4 — Süreklilik ve Redaksiyon',
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 280, after: 160 },
        }),
      );
    }

    const tierSuffix = question.tier ? ` (Tier ${question.tier})` : '';
    children.push(
      new Paragraph({
        text: `${question.title}${tierSuffix}`,
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 180, after: 80 },
      }),
    );

    children.push(...answerToDocxParagraphs(answers[question.id]));

    const qNote = review?.question_notes?.[question.id];
    if (qNote && qNote.trim().length > 0) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: 'Editör Notu: ', bold: true, italics: true, color: '475569' }),
            new TextRun({ text: qNote.trim(), italics: true, color: '475569' }),
          ],
          spacing: { before: 40, after: 160 },
        }),
      );
    }
  }

  if (richQuestions.length === 0) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: 'Bölüm 3 veya Bölüm 4 için kayıtlı soru bulunamadı.',
            italics: true,
            color: '666666',
          }),
        ],
      }),
    );
  }

  const docx = new Document({
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(docx);
  const filename = `${slugifyFilename(profile.nickname || profile.full_name || 'aday')}-ceviri.docx`;
  saveAs(blob, filename);
}
