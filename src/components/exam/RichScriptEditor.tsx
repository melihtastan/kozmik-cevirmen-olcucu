import { useEffect, useRef } from 'react';
import DOMPurify from 'dompurify';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { TextStyle } from '@tiptap/extension-text-style';
import { Color } from '@tiptap/extension-color';
import { Bold, Italic, Palette, Redo2, Undo2 } from 'lucide-react';

export interface RichScriptEditorProps {
  valueHtml: string;
  onChange: (payload: {
    html: string;
    json: Record<string, unknown>;
    plainText: string;
  }) => void;
  onPasteTelemetry?: (pastedCharCount: number) => void;
  placeholder?: string;
  minHeightClassName?: string;
  readOnly?: boolean;
  editorKey?: string;
}

interface ColorSwatch {
  label: string;
  hex: string;
  isDefault?: boolean;
}

const COLOR_SWATCHES: ColorSwatch[] = [
  { label: 'Varsayılan (Normal)', hex: '#F5F2FA', isDefault: true },
  { label: 'Kırmızı', hex: '#EF4444' },
  { label: 'Mavi', hex: '#3B82F6' },
  { label: 'Yeşil', hex: '#22C55E' },
  { label: 'Sarı / Amber', hex: '#F59E0B' },
  { label: 'Mor', hex: '#A855F7' },
];

const DEFAULT_COLOR_HEXES = new Set(['#f5f2fa', '#000000', '#000', '#fff', '#ffffff']);

function normalizeHtmlForComparison(html: string): string {
  const trimmed = (html || '').trim();
  if (trimmed === '' || trimmed === '<p></p>') {
    return '';
  }
  return trimmed;
}

function normalizeColorHex(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return null;
  if (trimmed.startsWith('#')) {
    if (trimmed.length === 4) {
      return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
    }
    return trimmed.slice(0, 7);
  }
  const rgbMatch = trimmed.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/);
  if (rgbMatch) {
    const r = Number(rgbMatch[1]).toString(16).padStart(2, '0');
    const g = Number(rgbMatch[2]).toString(16).padStart(2, '0');
    const b = Number(rgbMatch[3]).toString(16).padStart(2, '0');
    return `#${r}${g}${b}`;
  }
  return null;
}

/**
 * Yapıştırılan zengin HTML'den bozuk font/arkaplan/başlık/tablo kalıntılarını
 * temizler; yalnızca izin verilen temel biçimlendirme etiketlerini ve güvenli
 * metin rengi bilgisini bırakır. Koyu temada görünmez siyah rengi sıfırlar.
 */
function sanitizePastedHtml(rawHtml: string): string {
  const clean = DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS: ['p', 'br', 'strong', 'b', 'em', 'i', 'span', 'div'],
    ALLOWED_ATTR: ['style'],
  });

  if (typeof document === 'undefined') {
    return clean;
  }

  const template = document.createElement('template');
  template.innerHTML = clean;

  const styledElements = template.content.querySelectorAll('[style]');
  styledElements.forEach((el) => {
    const htmlEl = el as HTMLElement;
    const rawColor = htmlEl.style.color;
    const normalized = normalizeColorHex(rawColor);

    htmlEl.removeAttribute('style');

    if (normalized && !DEFAULT_COLOR_HEXES.has(normalized)) {
      htmlEl.style.color = normalized.toUpperCase();
    }
  });

  return template.innerHTML;
}

function computeTextStats(plainText: string): {
  wordCount: number;
  blockCount: number;
  charCount: number;
} {
  const lines = plainText
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const combined = lines.join('\n');
  const words = combined
    .split(/\s+/)
    .map((word) => word.trim())
    .filter((word) => word.length > 0);

  return {
    wordCount: words.length,
    blockCount: lines.length,
    charCount: combined.length,
  };
}

export function RichScriptEditor({
  valueHtml,
  onChange,
  onPasteTelemetry,
  placeholder = 'Çeviri scriptini buraya yazın…',
  minHeightClassName = 'min-h-[300px]',
  readOnly = false,
  editorKey,
}: RichScriptEditorProps) {
  const onChangeRef = useRef(onChange);
  const onPasteTelemetryRef = useRef(onPasteTelemetry);
  const lastEmittedHtmlRef = useRef<string>(normalizeHtmlForComparison(valueHtml));
  const prevEditorKeyRef = useRef<string | undefined>(editorKey);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onPasteTelemetryRef.current = onPasteTelemetry;
  }, [onPasteTelemetry]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        bulletList: false,
        orderedList: false,
        listItem: false,
        listKeymap: false,
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        link: false,
        underline: false,
        undoRedo: {
          depth: 100,
        },
      }),
      TextStyle,
      Color.configure({ types: ['textStyle'] }),
    ],
    content: valueHtml || '',
    editable: !readOnly,
    editorProps: {
      attributes: {
        class: 'ProseMirror focus:outline-none',
        'aria-label': 'Çeviri script editörü',
        'aria-multiline': 'true',
        role: 'textbox',
        spellcheck: 'true',
        lang: 'tr',
      },
      transformPastedHTML: sanitizePastedHtml,
      handlePaste: (_view, event) => {
        const plain = event.clipboardData?.getData('text/plain') ?? '';
        if (plain.length > 0) {
          onPasteTelemetryRef.current?.(plain.length);
        }
        // Yapıştırmayı ASLA engelleme
        return false;
      },
    },
    onUpdate: ({ editor: currentEditor }) => {
      const html = currentEditor.getHTML();
      const json = currentEditor.getJSON() as Record<string, unknown>;
      const plainText = currentEditor.getText({ blockSeparator: '\n' });
      lastEmittedHtmlRef.current = normalizeHtmlForComparison(html);
      onChangeRef.current({ html, json, plainText });
    },
  });

  // readOnly değişikliklerini senkronize et
  useEffect(() => {
    if (!editor) return;
    if (editor.isEditable === readOnly) {
      editor.setEditable(!readOnly);
    }
  }, [editor, readOnly]);

  // editorKey veya dışarıdan valueHtml değişikliklerini senkronize et
  useEffect(() => {
    if (!editor) return;

    const normalizedIncoming = normalizeHtmlForComparison(valueHtml);
    const keyChanged = editorKey !== prevEditorKeyRef.current;

    if (keyChanged) {
      prevEditorKeyRef.current = editorKey;
      editor.commands.setContent(valueHtml || '', { emitUpdate: false });
      lastEmittedHtmlRef.current = normalizeHtmlForComparison(editor.getHTML());
      return;
    }

    if (normalizedIncoming !== lastEmittedHtmlRef.current) {
      const currentNormalized = normalizeHtmlForComparison(editor.getHTML());
      if (normalizedIncoming !== currentNormalized) {
        editor.commands.setContent(valueHtml || '', { emitUpdate: false });
      }
      lastEmittedHtmlRef.current = normalizedIncoming;
    }
  }, [editor, editorKey, valueHtml]);

  const editorState = useEditorState({
    editor,
    selector: (snapshot) => {
      const current = snapshot.editor;
      if (!current) {
        return {
          isBold: false,
          isItalic: false,
          activeColor: null as string | null,
          canUndo: false,
          canRedo: false,
          isEmpty: true,
          wordCount: 0,
          blockCount: 0,
          charCount: 0,
        };
      }

      const rawColor = current.getAttributes('textStyle')?.color as string | undefined;
      const activeColor = normalizeColorHex(rawColor);
      const plainText = current.getText({ blockSeparator: '\n' });
      const stats = computeTextStats(plainText);

      return {
        isBold: current.isActive('bold'),
        isItalic: current.isActive('italic'),
        activeColor,
        canUndo: current.can().chain().focus().undo().run(),
        canRedo: current.can().chain().focus().redo().run(),
        isEmpty: current.isEmpty && stats.charCount === 0,
        ...stats,
      };
    },
  });

  const activeColor = editorState?.activeColor ?? null;
  const isDefaultColorActive =
    !activeColor || activeColor === '#f5f2fa' || activeColor === '#000000';
  const pickerDisplayHex = isDefaultColorActive ? '#f5f2fa' : activeColor;
  const isCustomColorActive =
    !isDefaultColorActive &&
    !COLOR_SWATCHES.some(
      (swatch) => !swatch.isDefault && swatch.hex.toLowerCase() === activeColor
    );

  const handleApplyColor = (hex: string, isDefault = false) => {
    if (!editor || readOnly) return;
    const lowered = hex.toLowerCase();
    if (isDefault || lowered === '#f5f2fa' || lowered === '#000000') {
      editor.chain().focus().unsetColor().run();
    } else {
      editor.chain().focus().setColor(hex.toUpperCase()).run();
    }
  };

  const toolbarBtnBase =
    'inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] border transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:pointer-events-none';

  const toolbarBtnInactive =
    'border-transparent bg-transparent text-[var(--ink-body)] hover:bg-[var(--bg-panel-tint)] hover:text-[var(--ink-heading)]';

  const toolbarBtnActive =
    'border-[var(--brand-tag)]/60 bg-[var(--brand-primary)]/25 text-[var(--brand-tag)]';

  return (
    <div className="flex flex-col overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] focus-within:border-[var(--brand-tag)]/70 transition-colors">
      {/* Toolbar (--bg-elevated) */}
      <div
        role="toolbar"
        aria-label="Metin biçimlendirme araç çubuğu"
        className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2"
      >
        {/* Kalın & İtalik */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={readOnly || !editor}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor?.chain().focus().toggleBold().run()}
            aria-pressed={editorState?.isBold ?? false}
            aria-label="Kalın (Ctrl+B)"
            title="Kalın (Ctrl+B)"
            className={[
              toolbarBtnBase,
              editorState?.isBold ? toolbarBtnActive : toolbarBtnInactive,
            ].join(' ')}
          >
            <Bold className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={readOnly || !editor}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor?.chain().focus().toggleItalic().run()}
            aria-pressed={editorState?.isItalic ?? false}
            aria-label="İtalik (Ctrl+I)"
            title="İtalik (Ctrl+I)"
            className={[
              toolbarBtnBase,
              editorState?.isItalic ? toolbarBtnActive : toolbarBtnInactive,
            ].join(' ')}
          >
            <Italic className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <span
          className="mx-0.5 h-5 w-px bg-[var(--border-subtle)]"
          aria-hidden="true"
        />

        {/* Metin Rengi Paleti + Özel Renk Seçici */}
        <div
          className="flex flex-wrap items-center gap-1"
          role="group"
          aria-label="Metin rengi"
        >
          {COLOR_SWATCHES.map((swatch) => {
            const isActive = swatch.isDefault
              ? isDefaultColorActive
              : activeColor === swatch.hex.toLowerCase();

            return (
              <button
                key={swatch.hex}
                type="button"
                disabled={readOnly || !editor}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleApplyColor(swatch.hex, swatch.isDefault)}
                aria-pressed={isActive}
                aria-label={`Metin rengi: ${swatch.label}`}
                title={swatch.label}
                className={[
                  'inline-flex h-7 w-7 items-center justify-center rounded-full border transition-all duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
                  isActive
                    ? 'border-[var(--brand-tag)] bg-[var(--bg-panel-tint)] ring-2 ring-[var(--brand-glow)]'
                    : 'border-transparent hover:border-[var(--border-strong)] hover:bg-[var(--bg-panel-tint)]/60',
                ].join(' ')}
              >
                <span
                  className="h-3.5 w-3.5 rounded-full border border-white/20"
                  style={{ backgroundColor: swatch.hex }}
                  aria-hidden="true"
                />
              </button>
            );
          })}

          {/* Özel Renk Seçici */}
          <label
            title="Özel renk seç"
            className={[
              'relative inline-flex h-7 items-center gap-1.5 rounded-full border px-2 text-[11px] font-medium transition-colors cursor-pointer',
              readOnly || !editor
                ? 'opacity-40 pointer-events-none'
                : isCustomColorActive
                  ? 'border-[var(--brand-tag)] bg-[var(--bg-panel-tint)] text-[var(--ink-heading)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-strong)]',
            ].join(' ')}
          >
            <Palette className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/25"
              style={{ backgroundColor: pickerDisplayHex }}
              aria-hidden="true"
            />
            <input
              type="color"
              disabled={readOnly || !editor}
              value={pickerDisplayHex}
              onChange={(e) => handleApplyColor(e.target.value)}
              aria-label="Özel metin rengi seçici"
              className="sr-only"
            />
          </label>
        </div>

        {/* Geri Al / İleri Al */}
        <div className="ml-auto flex items-center gap-0.5">
          <button
            type="button"
            disabled={readOnly || !editor || !(editorState?.canUndo ?? false)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor?.chain().focus().undo().run()}
            aria-label="Geri al (Ctrl+Z)"
            title="Geri al (Ctrl+Z)"
            className={[toolbarBtnBase, toolbarBtnInactive].join(' ')}
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={readOnly || !editor || !(editorState?.canRedo ?? false)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor?.chain().focus().redo().run()}
            aria-label="İleri al (Ctrl+Y)"
            title="İleri al (Ctrl+Y)"
            className={[toolbarBtnBase, toolbarBtnInactive].join(' ')}
          >
            <Redo2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Editör Alanı */}
      <div
        className={[
          'relative flex-1 bg-[var(--bg-surface)] cursor-text',
          minHeightClassName,
        ]
          .filter(Boolean)
          .join(' ')}
        onClick={(e) => {
          if (e.target === e.currentTarget && editor && !readOnly) {
            editor.commands.focus('end');
          }
        }}
      >
        {(editorState?.isEmpty ?? true) && !readOnly && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-4 left-[1.125rem] right-4 text-[0.975rem] leading-[1.65] text-[var(--ink-subtle)] select-none"
          >
            {placeholder}
          </span>
        )}
        <EditorContent editor={editor} />
      </div>

      {/* Sade Nötr Alt Sayaç Şeridi (İpucu yok) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/45 px-3.5 py-2 font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
        <div className="flex items-center gap-3.5">
          <span>
            <strong className="font-semibold text-[var(--ink-strong)]">
              {editorState?.wordCount ?? 0}
            </strong>{' '}
            kelime
          </span>
          <span className="h-3 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-[var(--ink-strong)]">
              {editorState?.blockCount ?? 0}
            </strong>{' '}
            blok
          </span>
          <span className="h-3 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-[var(--ink-strong)]">
              {editorState?.charCount ?? 0}
            </strong>{' '}
            karakter
          </span>
        </div>

        <span className="hidden text-[var(--ink-subtle)] sm:inline">
          Ctrl+B · Ctrl+I
        </span>
      </div>
    </div>
  );
}
