import type { AnswerDoc, AutoFormatReport, FormatOverview } from '@/types/schema';

interface TextRun {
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

const DEFAULT_COLORS = new Set(['#F5F2FA', '#000000']);
const IGNORED_COLOR_KEYWORDS = new Set([
  'inherit',
  'initial',
  'unset',
  'revert',
  'transparent',
  'currentcolor',
  'none',
]);

const NAMED_COLORS: Record<string, string> = {
  white: '#FFFFFF',
  black: '#000000',
  red: '#FF0000',
  green: '#008000',
  blue: '#0000FF',
  yellow: '#FFFF00',
  orange: '#FFA500',
  purple: '#800080',
  cyan: '#00FFFF',
  magenta: '#FF00FF',
  pink: '#FFC0CB',
  gray: '#808080',
  grey: '#808080',
};

const QUICK_TAG_PATTERNS: Array<{ canonical: string; regex: RegExp }> = [
  { canonical: '[SFX]', regex: /\[\s*SFX\s*\]/iu },
  { canonical: '[ARKA PLAN]', regex: /\[\s*ARKA\s+PLAN\s*\]/iu },
  { canonical: '[ÇN:]', regex: /\[\s*ÇN\s*:/iu },
];

const BLOCK_TAGS = new Set(['p', 'div', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote']);

function toHexByte(value: number): string {
  const clamped = Math.max(0, Math.min(255, Math.round(value)));
  return clamped.toString(16).padStart(2, '0').toUpperCase();
}

/**
 * Hex (#rgb, #rrggbb, #rrggbbaa), rgb()/rgba() ve temel CSS renk isimlerini
 * normalize büyük harf `#RRGGBB` formatına çevirir. Varsayılan renkleri `null` döndürür.
 */
export function normalizeColorToHex(raw: string): string | null {
  if (!raw) {
    return null;
  }
  const cleaned = raw.trim().toLowerCase().replace(/!important$/i, '').trim();
  if (!cleaned || IGNORED_COLOR_KEYWORDS.has(cleaned)) {
    return null;
  }

  let hex: string | null = null;

  if (cleaned in NAMED_COLORS) {
    hex = NAMED_COLORS[cleaned];
  } else if (cleaned.startsWith('#')) {
    const body = cleaned.slice(1);
    if (/^[0-9a-f]{3}$/i.test(body)) {
      hex = `#${body[0]}${body[0]}${body[1]}${body[1]}${body[2]}${body[2]}`.toUpperCase();
    } else if (/^[0-9a-f]{6}$/i.test(body)) {
      hex = `#${body}`.toUpperCase();
    } else if (/^[0-9a-f]{8}$/i.test(body)) {
      // Alpha kanalı sıfırsa görünmez renk kabul et
      const alpha = parseInt(body.slice(6, 8), 16);
      if (alpha === 0) {
        return null;
      }
      hex = `#${body.slice(0, 6)}`.toUpperCase();
    }
  } else {
    const rgbMatch = cleaned.match(
      /^rgba?\(\s*([\d.]+)(?:\s*,\s*|\s+)([\d.]+)(?:\s*,\s*|\s+)([\d.]+)(?:\s*(?:,|\/)\s*([\d.]+%?))?\s*\)$/,
    );
    if (rgbMatch) {
      const r = Number(rgbMatch[1]);
      const g = Number(rgbMatch[2]);
      const b = Number(rgbMatch[3]);
      if (rgbMatch[4] !== undefined) {
        const rawAlpha = rgbMatch[4].endsWith('%')
          ? Number(rgbMatch[4].slice(0, -1)) / 100
          : Number(rgbMatch[4]);
        if (Number.isFinite(rawAlpha) && rawAlpha <= 0) {
          return null;
        }
      }
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        hex = `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
      }
    }
  }

  if (!hex || DEFAULT_COLORS.has(hex)) {
    return null;
  }
  return hex;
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

function extractColorFromAttributes(attrString: string): string | null {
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

function extractTagsFromText(plainText: string): string[] {
  const found: string[] = [];
  for (const { canonical, regex } of QUICK_TAG_PATTERNS) {
    if (regex.test(plainText)) {
      found.push(canonical);
    }
  }
  return found;
}

function summarizeBlocks(blocks: TextRun[][]): AutoFormatReport {
  let blockCount = 0;
  let boldCount = 0;
  let italicCount = 0;
  let hasBoldItalic = false;
  const colors = new Set<string>();
  const blockTexts: string[] = [];

  for (const runs of blocks) {
    const rawText = runs.map((r) => r.text).join('');
    const trimmed = rawText.trim();
    if (!trimmed) {
      continue;
    }

    blockCount += 1;
    blockTexts.push(trimmed);

    let inBold = false;
    let inItalic = false;

    for (const run of runs) {
      const hasVisibleText = run.text.trim().length > 0;
      if (!hasVisibleText) {
        if (!run.bold) {
          inBold = false;
        }
        if (!run.italic) {
          inItalic = false;
        }
        continue;
      }

      if (run.bold && !inBold) {
        boldCount += 1;
      }
      if (run.italic && !inItalic) {
        italicCount += 1;
      }
      if (run.bold && run.italic) {
        hasBoldItalic = true;
      }
      if (run.color) {
        colors.add(run.color);
      }

      inBold = run.bold;
      inItalic = run.italic;
    }
  }

  const combinedText = blockTexts.join('\n');
  const words = combinedText
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean);

  return {
    block_count: blockCount,
    plain_char_count: combinedText.length,
    word_count: words.length,
    has_bold: boldCount > 0,
    bold_count: boldCount,
    has_italic: italicCount > 0,
    italic_count: italicCount,
    has_bold_italic: hasBoldItalic,
    colors_used: Array.from(colors),
    tags_used: extractTagsFromText(combinedText),
  };
}

function collectTiptapBlocks(json: Record<string, unknown>): TextRun[][] {
  const blocks: TextRun[][] = [];
  let currentBlock: TextRun[] = [];

  const flushBlock = () => {
    if (currentBlock.length > 0) {
      blocks.push(currentBlock);
      currentBlock = [];
    }
  };

  const walk = (node: TiptapNode) => {
    if (!node || typeof node !== 'object') {
      return;
    }

    if (node.type === 'hardBreak') {
      flushBlock();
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

      currentBlock.push({ text: node.text, bold, italic, color });
      return;
    }

    const isContainerBlock =
      node.type === 'paragraph' ||
      node.type === 'heading' ||
      node.type === 'blockquote' ||
      node.type === 'listItem';

    if (isContainerBlock) {
      flushBlock();
    }

    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        walk(child);
      }
    }

    if (isContainerBlock) {
      flushBlock();
    }
  };

  walk(json as TiptapNode);
  flushBlock();
  return blocks;
}

interface StyleFrame {
  tag: string;
  bold: boolean;
  italic: boolean;
  color: string | null;
}

/**
 * Tarayıcı ve Node.js (Vitest) ortamlarında güvenli çalışan saf HTML parçalayıcı.
 * DOMParser gerektirmez ve script/style içeriğini tamamen atlar.
 */
function collectHtmlBlocks(html: string): TextRun[][] {
  const sanitized = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');

  const blocks: TextRun[][] = [];
  let currentBlock: TextRun[] = [];
  const stack: StyleFrame[] = [];

  const flushBlock = () => {
    if (currentBlock.length > 0) {
      blocks.push(currentBlock);
      currentBlock = [];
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
        const style = getActiveStyle();
        currentBlock.push({ text: decoded, ...style });
      }
    } else if (tagToken) {
      const isClosing = tagToken.startsWith('</');
      const isSelfClosing = tagToken.endsWith('/>');
      const nameMatch = tagToken.match(/^<\/?\s*([a-zA-Z0-9]+)/);
      const tagName = nameMatch ? nameMatch[1].toLowerCase() : '';

      if (tagName === 'br') {
        flushBlock();
      } else if (isClosing) {
        if (BLOCK_TAGS.has(tagName)) {
          flushBlock();
        }
        // Yığında eşleşen en üst etiketi kapat
        for (let i = stack.length - 1; i >= 0; i -= 1) {
          if (stack[i].tag === tagName) {
            stack.splice(i);
            break;
          }
        }
      } else {
        if (BLOCK_TAGS.has(tagName)) {
          flushBlock();
        }
        if (!isSelfClosing) {
          const attrs = tagToken.slice(tagName.length + 1, -1);
          const color = extractColorFromAttributes(attrs);
          stack.push({
            tag: tagName,
            bold: tagName === 'strong' || tagName === 'b',
            italic: tagName === 'em' || tagName === 'i',
            color,
          });
        }
      }
    }

    match = tokenRegex.exec(sanitized);
  }

  flushBlock();
  return blocks;
}

/**
 * Tiptap JSON (varsa öncelikli) veya HTML içeriğini analiz edip
 * biçimlendirme, blok, kelime ve etiket raporunu üretir.
 */
export function analyzeRichText(
  html: string,
  json?: Record<string, unknown>,
): AutoFormatReport {
  if (json && typeof json === 'object' && Array.isArray(json.content)) {
    return summarizeBlocks(collectTiptapBlocks(json));
  }
  return summarizeBlocks(collectHtmlBlocks(html || ''));
}

/**
 * Sınav sonu Özet Kartı için kural-bağımsız aday kullanım istatistiği üretir.
 * Cevap anahtarına (`question_rules`) asla bakmaz.
 */
export function aggregateFormatOverview(
  answers: Record<string, AnswerDoc>,
  richQuestionIds: string[],
): FormatOverview {
  let usedBold = false;
  let usedItalic = false;
  let usedColor = false;
  const tagSet = new Set<string>();
  let totalBlocksCreated = 0;
  let panelsWithoutFormatting = 0;

  for (const questionId of richQuestionIds) {
    const answer = answers[questionId];
    if (!answer) {
      continue;
    }

    const report =
      answer.auto_format_report ??
      analyzeRichText(answer.rich_text_html ?? '', answer.rich_text_json);

    totalBlocksCreated += report.block_count;

    if (report.has_bold || report.has_bold_italic) {
      usedBold = true;
    }
    if (report.has_italic || report.has_bold_italic) {
      usedItalic = true;
    }
    if (report.colors_used.length > 0) {
      usedColor = true;
    }
    for (const tag of report.tags_used) {
      tagSet.add(tag);
    }

    const hasAnyFormatting =
      report.has_bold ||
      report.has_italic ||
      report.has_bold_italic ||
      report.colors_used.length > 0 ||
      report.tags_used.length > 0;

    if (report.plain_char_count > 0 && !hasAnyFormatting) {
      panelsWithoutFormatting += 1;
    }
  }

  const orderedTags = QUICK_TAG_PATTERNS.map((p) => p.canonical).filter((tag) =>
    tagSet.has(tag),
  );
  for (const tag of tagSet) {
    if (!orderedTags.includes(tag)) {
      orderedTags.push(tag);
    }
  }

  return {
    used_bold: usedBold,
    used_italic: usedItalic,
    used_color: usedColor,
    used_tags: orderedTags,
    total_blocks_created: totalBlocksCreated,
    panels_without_formatting: panelsWithoutFormatting,
  };
}
