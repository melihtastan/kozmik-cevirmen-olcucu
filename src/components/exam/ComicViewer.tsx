import { useCallback, useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import {
  ChevronLeft,
  ChevronRight,
  ImageOff,
  LayoutGrid,
  Maximize2,
  RotateCcw,
  Square,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface ComicViewerProps {
  imageUrls: string[];
  title?: string;
  compact?: boolean;
  className?: string;
}

interface FloatingControlsProps {
  zoomPercent: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  onFullscreen?: () => void;
}

function FloatingControls({
  zoomPercent,
  onZoomIn,
  onZoomOut,
  onReset,
  onFullscreen,
}: FloatingControlsProps) {
  const pillBtnClass =
    'inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--ink-strong)] transition-colors duration-150 hover:bg-[var(--bg-panel-tint)] hover:text-[var(--ink-heading)] active:bg-[var(--brand-active)]/35 cursor-pointer';

  return (
    <div
      className="inline-flex items-center gap-0.5 rounded-full border border-[var(--border-strong)]/80 bg-[var(--bg-well)]/88 px-1.5 py-1 shadow-[var(--shadow-control)] backdrop-blur-md"
      role="group"
      aria-label="Görsel yakınlaştırma kontrolleri"
    >
      <button
        type="button"
        onClick={onZoomOut}
        className={pillBtnClass}
        aria-label="Uzaklaştır"
        title="Uzaklaştır"
      >
        <ZoomOut className="h-4 w-4" aria-hidden="true" />
      </button>

      <span
        className="min-w-[46px] px-1 text-center font-mono text-[11px] font-semibold text-[var(--ink-strong)] tabular-nums select-none"
        aria-live="polite"
      >
        {zoomPercent}%
      </span>

      <button
        type="button"
        onClick={onZoomIn}
        className={pillBtnClass}
        aria-label="Yakınlaştır"
        title="Yakınlaştır"
      >
        <ZoomIn className="h-4 w-4" aria-hidden="true" />
      </button>

      <span
        className="mx-1 h-4 w-px bg-[var(--border-strong)]"
        aria-hidden="true"
      />

      <button
        type="button"
        onClick={onReset}
        className={pillBtnClass}
        aria-label="Görünümü sıfırla"
        title="Sıfırla"
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {onFullscreen && (
        <button
          type="button"
          onClick={onFullscreen}
          className={pillBtnClass}
          aria-label="Tam ekran aç"
          title="Tam Ekran"
        >
          <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

interface PanelImageFrameProps {
  src: string;
  alt: string;
  className?: string;
}

function PanelImageFrame({ src, alt, className = '' }: PanelImageFrameProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const hasError = failedSrc === src;

  if (hasError) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 p-8 text-center text-[var(--ink-muted)]">
        <ImageOff className="h-7 w-7 text-[var(--ink-subtle)]" aria-hidden="true" />
        <p className="m-0 text-sm font-medium text-[var(--ink-strong)]">
          Görsel yüklenemedi
        </p>
        <p className="m-0 text-xs text-[var(--ink-muted)]">
          Bağlantıyı kontrol edin veya diğer paneli inceleyin.
        </p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      draggable={false}
      onError={() => setFailedSrc(src)}
      className={[
        'block h-auto w-auto max-w-full select-none object-contain',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    />
  );
}

export function ComicViewer({
  imageUrls,
  title,
  compact = false,
  className = '',
}: ComicViewerProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [viewMode, setViewMode] = useState<'single' | 'strip'>('single');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [inlineZoomPercent, setInlineZoomPercent] = useState(100);
  const [lightboxZoomPercent, setLightboxZoomPercent] = useState(100);

  const count = imageUrls.length;
  const safeIndex = count > 0 ? Math.min(activeIndex, count - 1) : 0;
  const currentUrl = count > 0 ? imageUrls[safeIndex] : '';
  const hasMultiple = count > 1;
  const panelLabel = `Panel ${safeIndex + 1}`;
  const fullAlt = title ? `${title} — ${panelLabel}` : panelLabel;

  // imageUrls değiştiğinde (yeni soru) geçersiz indeksi ve zoom yüzdesini sıfırla
  const urlsSignature = imageUrls.join('|');
  useEffect(() => {
    setActiveIndex(0);
    setViewMode('single');
    setInlineZoomPercent(100);
    setLightboxZoomPercent(100);
  }, [urlsSignature]);

  const goToPrev = useCallback(() => {
    if (!hasMultiple) return;
    setActiveIndex((prev) => (prev - 1 + count) % count);
    setInlineZoomPercent(100);
    setLightboxZoomPercent(100);
  }, [count, hasMultiple]);

  const goToNext = useCallback(() => {
    if (!hasMultiple) return;
    setActiveIndex((prev) => (prev + 1) % count);
    setInlineZoomPercent(100);
    setLightboxZoomPercent(100);
  }, [count, hasMultiple]);

  const selectPanel = useCallback((index: number) => {
    setActiveIndex(index);
    setInlineZoomPercent(100);
    setLightboxZoomPercent(100);
  }, []);

  // Lightbox açıkken ok tuşlarıyla panel geçişi
  useEffect(() => {
    if (!lightboxOpen || !hasMultiple) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goToPrev();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        goToNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxOpen, hasMultiple, goToNext, goToPrev]);

  if (count === 0) {
    return (
      <div
        className={[
          'flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-well)] p-8 text-center',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <ImageOff
          className="h-7 w-7 text-[var(--ink-subtle)]"
          aria-hidden="true"
        />
        <p className="m-0 text-sm font-medium text-[var(--ink-strong)]">
          Panel görseli henüz eklenmemiş
        </p>
      </div>
    );
  }

  return (
    <div
      className={[
        'flex flex-col gap-2 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {/* Üst ince meta şeridi (kompakt modda yalnızca birden fazla panel veya başlık varsa) */}
      {(!compact || hasMultiple || title) && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1.5 py-1">
          <div className="flex min-w-0 items-center gap-2">
            {title && (
              <span className="truncate text-xs font-semibold tracking-[-0.01em] text-[var(--ink-strong)]">
                {title}
              </span>
            )}
            {hasMultiple && (
              <span className="shrink-0 rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--bg-well)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--ink-muted)] tabular-nums">
                {safeIndex + 1} / {count}
              </span>
            )}
          </div>

          {!compact && hasMultiple && (
            <div
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-well)] p-0.5"
              role="group"
              aria-label="Görünüm modu"
            >
              <button
                type="button"
                onClick={() => setViewMode('single')}
                aria-pressed={viewMode === 'single'}
                className={[
                  'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                  viewMode === 'single'
                    ? 'bg-[var(--bg-elevated)] text-[var(--ink-heading)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-strong)]',
                ].join(' ')}
              >
                <Square className="h-3 w-3" aria-hidden="true" />
                <span>Tekli</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('strip')}
                aria-pressed={viewMode === 'strip'}
                className={[
                  'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                  viewMode === 'strip'
                    ? 'bg-[var(--bg-elevated)] text-[var(--ink-heading)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-strong)]',
                ].join(' ')}
              >
                <LayoutGrid className="h-3 w-3" aria-hidden="true" />
                <span>Tüm Paneller</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Çökük görsel yuvası (--bg-well, kırpmadan object-contain) */}
      {compact ? (
        <div className="group relative overflow-hidden rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--bg-well)]">
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="flex h-48 w-full items-center justify-center p-2 cursor-zoom-in sm:h-56"
            aria-label={`${fullAlt} — Tam ekran incele`}
          >
            <PanelImageFrame
              src={currentUrl}
              alt={fullAlt}
              className="max-h-full rounded-[2px]"
            />
          </button>

          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)]/80 bg-[var(--bg-well)]/88 px-3 py-1.5 text-[11px] font-semibold text-[var(--ink-strong)] shadow-[var(--shadow-control)] backdrop-blur-md transition-colors hover:bg-[var(--bg-panel-tint)] hover:text-[var(--ink-heading)] cursor-pointer"
            aria-label="Görseli büyüt"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Büyüt</span>
          </button>
        </div>
      ) : viewMode === 'strip' && hasMultiple ? (
        <div className="rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--bg-well)] p-2">
          <div className="flex flex-col gap-2">
            {imageUrls.map((url, idx) => {
              const isSelected = idx === safeIndex;
              return (
                <button
                  key={`${url}-${idx}`}
                  type="button"
                  onClick={() => {
                    selectPanel(idx);
                    setLightboxOpen(true);
                  }}
                  className={[
                    'group relative flex w-full flex-col items-center overflow-hidden rounded-[var(--radius-panel)] border bg-[var(--bg-canvas)]/60 p-1.5 text-left transition-colors cursor-zoom-in',
                    isSelected
                      ? 'border-[var(--brand-tag)] ring-1 ring-[var(--brand-tag)]/35'
                      : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
                  ].join(' ')}
                  aria-label={`Panel ${idx + 1} — Tam ekran incele`}
                >
                  <PanelImageFrame
                    src={url}
                    alt={title ? `${title} — Panel ${idx + 1}` : `Panel ${idx + 1}`}
                    className="max-h-[340px] rounded-[2px]"
                  />
                  <span className="absolute top-2.5 left-2.5 rounded-full border border-[var(--border-strong)]/80 bg-[var(--bg-well)]/90 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--ink-strong)] tabular-nums backdrop-blur-sm">
                    Panel {idx + 1}
                  </span>
                  <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)]/80 bg-[var(--bg-well)]/88 px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-strong)] opacity-90 backdrop-blur-sm transition-opacity group-hover:opacity-100">
                    <Maximize2 className="h-3 w-3" aria-hidden="true" />
                    <span>İncele</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--bg-well)]">
          <TransformWrapper
            key={`inline-${safeIndex}-${currentUrl}`}
            initialScale={1}
            minScale={0.75}
            maxScale={5}
            centerOnInit
            limitToBounds
            doubleClick={{ mode: 'toggle', step: 0.9 }}
            wheel={{ step: 0.14 }}
            onTransform={(_ref, state) => {
              const nextPct = Math.round(state.scale * 100);
              setInlineZoomPercent((prev) => (prev === nextPct ? prev : nextPct));
            }}
          >
            {({ zoomIn, zoomOut, resetTransform }) => (
              <>
                <TransformComponent
                  wrapperClass="!w-full !h-[420px] sm:!h-[520px] min-[960px]:!h-[calc(100vh-14.5rem)] min-[960px]:min-h-[460px] min-[960px]:max-h-[760px] cursor-grab active:cursor-grabbing"
                  contentClass="!flex !w-full !h-full !items-center !justify-center p-2"
                >
                  <PanelImageFrame
                    src={currentUrl}
                    alt={fullAlt}
                    className="max-h-full max-w-full rounded-[2px]"
                  />
                </TransformComponent>

                {/* Sol / Sağ hızlı panel geçiş okları */}
                {hasMultiple && (
                  <>
                    <button
                      type="button"
                      onClick={goToPrev}
                      className="absolute top-1/2 left-2.5 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)]/80 bg-[var(--bg-well)]/85 text-[var(--ink-strong)] shadow-[var(--shadow-control)] backdrop-blur-md transition-colors hover:bg-[var(--bg-panel-tint)] hover:text-[var(--ink-heading)] cursor-pointer"
                      aria-label="Önceki panel"
                      title="Önceki panel"
                    >
                      <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={goToNext}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)]/80 bg-[var(--bg-well)]/85 text-[var(--ink-strong)] shadow-[var(--shadow-control)] backdrop-blur-md transition-colors hover:bg-[var(--bg-panel-tint)] hover:text-[var(--ink-heading)] cursor-pointer"
                      aria-label="Sonraki panel"
                      title="Sonraki panel"
                    >
                      <ChevronRight className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </>
                )}

                {/* Yüzen Pinterest tarzı zoom/lightbox pill kontrolleri */}
                <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3">
                  <div className="pointer-events-auto">
                    <FloatingControls
                      zoomPercent={inlineZoomPercent}
                      onZoomIn={() => zoomIn(0.35)}
                      onZoomOut={() => zoomOut(0.35)}
                      onReset={() => resetTransform()}
                      onFullscreen={() => setLightboxOpen(true)}
                    />
                  </div>
                </div>
              </>
            )}
          </TransformWrapper>
        </div>
      )}

      {/* Çoklu panel seçici şerit (8px gutter) */}
      {hasMultiple && (
        <div
          className="grid grid-cols-3 gap-2 pt-0.5 sm:flex sm:flex-wrap"
          role="tablist"
          aria-label="Panel seçici"
        >
          {imageUrls.map((url, idx) => {
            const isActive = idx === safeIndex;
            return (
              <button
                key={`thumb-${url}-${idx}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  selectPanel(idx);
                  if (!compact && viewMode === 'strip') {
                    setViewMode('single');
                  }
                }}
                className={[
                  'flex items-center gap-2 rounded-[var(--radius-control)] border px-2 py-1.5 text-left transition-colors cursor-pointer sm:min-w-[104px]',
                  isActive
                    ? 'border-[var(--brand-tag)] bg-[var(--bg-panel-tint)] text-[var(--ink-heading)] ring-1 ring-[var(--brand-tag)]/30'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-well)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-strong)]',
                ].join(' ')}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                  <img
                    src={url}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="h-full w-full object-contain"
                  />
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                  Panel {idx + 1}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Erişilebilir Tam Ekran Lightbox Modal */}
      <Dialog.Root
        open={lightboxOpen}
        onOpenChange={(nextOpen) => {
          setLightboxOpen(nextOpen);
          if (nextOpen) {
            setLightboxZoomPercent(100);
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgba(11,9,16,0.88)] backdrop-blur-sm" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed inset-3 z-50 flex flex-col overflow-hidden rounded-[var(--radius-lightbox)] border border-[var(--border-strong)] bg-[var(--bg-well)] shadow-[var(--shadow-modal)] outline-none sm:inset-5"
          >
            {/* Lightbox Üst Bar */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <Dialog.Title className="m-0 truncate font-display text-sm font-semibold text-[var(--ink-heading)] sm:text-base">
                  {title ? `${title} — ${panelLabel}` : panelLabel}
                </Dialog.Title>
                {hasMultiple && (
                  <span className="shrink-0 rounded-full border border-[var(--border-strong)] bg-[var(--bg-well)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--ink-muted)] tabular-nums">
                    {safeIndex + 1} / {count}
                  </span>
                )}
              </div>

              <Dialog.Close asChild>
                <button
                  type="button"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--ink-strong)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-panel-tint)] hover:text-[var(--ink-heading)] cursor-pointer"
                  aria-label="Tam ekran görünümü kapat"
                  title="Kapat (Esc)"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </Dialog.Close>
            </div>

            {/* Lightbox Zoom / Pan Alanı */}
            <div className="relative flex-1 overflow-hidden bg-[var(--bg-well)]">
              <TransformWrapper
                key={`lightbox-${safeIndex}-${currentUrl}`}
                initialScale={1}
                minScale={0.5}
                maxScale={6}
                centerOnInit
                limitToBounds
                doubleClick={{ mode: 'toggle', step: 1 }}
                wheel={{ step: 0.16 }}
                onTransform={(_ref, state) => {
                  const nextPct = Math.round(state.scale * 100);
                  setLightboxZoomPercent((prev) =>
                    prev === nextPct ? prev : nextPct
                  );
                }}
              >
                {({ zoomIn, zoomOut, resetTransform }) => (
                  <>
                    <TransformComponent
                      wrapperClass="!w-full !h-full cursor-grab active:cursor-grabbing"
                      contentClass="!flex !w-full !h-full !items-center !justify-center p-4 sm:p-8"
                    >
                      <PanelImageFrame
                        src={currentUrl}
                        alt={fullAlt}
                        className="max-h-[calc(100vh-11rem)] max-w-full rounded-[2px]"
                      />
                    </TransformComponent>

                    {hasMultiple && (
                      <>
                        <button
                          type="button"
                          onClick={goToPrev}
                          className="absolute top-1/2 left-4 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/90 text-[var(--ink-heading)] shadow-[var(--shadow-control)] backdrop-blur-md transition-colors hover:bg-[var(--bg-panel-tint)] cursor-pointer"
                          aria-label="Önceki panel"
                          title="Önceki panel (←)"
                        >
                          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={goToNext}
                          className="absolute top-1/2 right-4 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/90 text-[var(--ink-heading)] shadow-[var(--shadow-control)] backdrop-blur-md transition-colors hover:bg-[var(--bg-panel-tint)] cursor-pointer"
                          aria-label="Sonraki panel"
                          title="Sonraki panel (→)"
                        >
                          <ChevronRight className="h-5 w-5" aria-hidden="true" />
                        </button>
                      </>
                    )}

                    <div className="pointer-events-none absolute inset-x-0 bottom-4 flex flex-col items-center gap-2 px-4">
                      <div className="pointer-events-auto">
                        <FloatingControls
                          zoomPercent={lightboxZoomPercent}
                          onZoomIn={() => zoomIn(0.4)}
                          onZoomOut={() => zoomOut(0.4)}
                          onReset={() => resetTransform()}
                        />
                      </div>
                      <span className="rounded-full bg-[var(--bg-well)]/80 px-3 py-0.5 font-mono text-[11px] text-[var(--ink-muted)] backdrop-blur-sm">
                        Kaydırmak için sürükle · Yakınlaştırmak için kaydır{hasMultiple ? ' · ← / → panel geçişi' : ''} · Esc kapat
                      </span>
                    </div>
                  </>
                )}
              </TransformWrapper>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
