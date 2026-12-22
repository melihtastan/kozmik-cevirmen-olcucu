import type { ReactNode } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CloudOff,
  Loader2,
} from 'lucide-react';
import type { SaveStatus } from '@/types/schema';

export type ExamStage = 1 | 2 | 3 | 4;

interface StageItem {
  id: ExamStage;
  label: string;
}

const STAGES: readonly StageItem[] = [
  { id: 1, label: '1. Profil' },
  { id: 2, label: '2. Arketip' },
  { id: 3, label: '3. Çeviri' },
  { id: 4, label: '4. Zanaat' },
] as const;

export interface StageStepperProps {
  currentStage: ExamStage;
  maxReachedStage?: ExamStage;
  onStageSelect?: (stage: ExamStage) => void;
}

export function StageStepper({
  currentStage,
  maxReachedStage,
  onStageSelect,
}: StageStepperProps) {
  const reachable = maxReachedStage ?? currentStage;

  return (
    <nav aria-label="Sınav aşamaları" className="flex h-full items-center">
      {/* Letterboxd düz uppercase tracked navigasyon — boxy pill kapsayıcı yok */}
      <ol className="hidden lg:flex h-full items-center gap-7">
        {STAGES.map((stage) => {
          const isCurrent = stage.id === currentStage;
          const isCompleted = stage.id < currentStage;
          const isClickable = Boolean(onStageSelect) && stage.id <= reachable;

          const baseClasses = [
            'nav-label-upper relative inline-flex h-full items-center gap-1.5 whitespace-nowrap transition-colors duration-150',
            isCurrent
              ? 'text-white'
              : isCompleted
                ? 'text-[var(--ink-high-contrast)]'
                : 'text-[var(--ink-muted)]',
            isClickable && !isCurrent
              ? 'hover:text-white cursor-pointer'
              : 'cursor-default',
            !isClickable && !isCurrent ? 'opacity-65' : '',
          ]
            .filter(Boolean)
            .join(' ');

          const content = (
            <>
              {isCompleted && (
                <Check
                  className="h-3 w-3 shrink-0 text-[var(--semantic-success)]"
                  strokeWidth={2.75}
                  aria-hidden="true"
                />
              )}
              <span>{stage.label}</span>
              {isCurrent && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--brand-tag)]"
                />
              )}
            </>
          );

          return (
            <li key={stage.id} className="h-full">
              {isClickable ? (
                <button
                  type="button"
                  onClick={() => onStageSelect?.(stage.id)}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={baseClasses}
                >
                  {content}
                </button>
              ) : (
                <span
                  aria-current={isCurrent ? 'step' : undefined}
                  className={baseClasses}
                >
                  {content}
                </span>
              )}
            </li>
          );
        })}
      </ol>

      {/* Kompakt görünüm (tablet / mobil) */}
      <div className="flex lg:hidden items-center gap-2 border-b-2 border-[var(--brand-tag)] py-1">
        <span className="nav-label-upper text-white whitespace-nowrap">
          {STAGES.find((s) => s.id === currentStage)?.label}
        </span>
      </div>
    </nav>
  );
}

export interface SaveStatusPillProps {
  status: SaveStatus;
  className?: string;
}

const SAVE_CONFIG: Record<
  Exclude<SaveStatus, 'idle'>,
  { label: string; textClass: string; icon: ReactNode }
> = {
  saving: {
    label: 'Kaydediliyor…',
    textClass: 'text-[var(--ink-strong)]',
    icon: <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--brand-tag)]" aria-hidden="true" />,
  },
  saved: {
    label: 'Kaydedildi',
    textClass: 'text-[var(--semantic-success)]',
    icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  offline: {
    label: 'Yerel Mod',
    textClass: 'text-[var(--ink-muted)]',
    icon: <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  error: {
    label: 'Kayıt Hatası',
    textClass: 'text-[var(--semantic-error)]',
    icon: <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />,
  },
};

export function SaveStatusPill({ status, className = '' }: SaveStatusPillProps) {
  if (status === 'idle') return null;

  const config = SAVE_CONFIG[status];

  return (
    <span
      role="status"
      aria-live="polite"
      className={[
        'inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap',
        config.textClass,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {config.icon}
      <span className="hidden sm:inline">{config.label}</span>
    </span>
  );
}

export interface AppShellProps {
  children: ReactNode;
  /** Merkezdeki 4 aşamalı sınav adım çubuğu */
  currentStage?: ExamStage;
  maxReachedStage?: ExamStage;
  onStageSelect?: (stage: ExamStage) => void;
  /** Sağ üst kayıt durumu rozeti */
  saveStatus?: SaveStatus;
  /** Sağ üst ekstra kontroller (örn. kronometre, rehber butonu) */
  headerRight?: ReactNode;
  /** Logo tıklama aksiyonu (ana sayfaya dönüş) */
  onBrandClick?: () => void;
  /** Bölüm 3 & 4 bölünmüş ekran için tam genişlik içerik */
  fullWidth?: boolean;
  /** <main> için ek sınıf */
  mainClassName?: string;
}

export function AppShell({
  children,
  currentStage,
  maxReachedStage,
  onStageSelect,
  saveStatus,
  headerRight,
  onBrandClick,
  fullWidth = false,
  mainClassName = '',
}: AppShellProps) {
  /* Kozmik logosu + temiz Source Serif 4 wordmark */
  const brandInner = (
    <>
      <img
        src="./logo.png"
        alt="Kozmik Çizgi Roman"
        className="h-9 w-auto shrink-0 object-contain"
      />
      <span className="font-serif text-[1.1rem] sm:text-[1.2rem] font-bold tracking-[-0.02em] text-white whitespace-nowrap">
        Çevirmen Ölçücü
      </span>
    </>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-body)]">
      {/* Letterboxd 72px düz üst bar */}
      <header className="sticky top-0 z-40 h-[72px] shrink-0 bg-[var(--bg-canvas)] border-b border-[var(--border-subtle)]">
        <div className="mx-auto flex h-full w-full items-center justify-between gap-4 px-4 sm:px-6">
          {/* Sol: Minimal tipografik wordmark */}
          <div className="flex min-w-0 items-center">
            {onBrandClick ? (
              <button
                type="button"
                onClick={onBrandClick}
                aria-label="Çevirmen Ölçücü ana sayfasına dön"
                className="inline-flex items-center gap-2.5 rounded-[var(--radius-control)] py-1 pr-2 transition-opacity hover:opacity-85 cursor-pointer"
              >
                {brandInner}
              </button>
            ) : (
              <div className="inline-flex items-center gap-2.5 py-1 pr-2">
                {brandInner}
              </div>
            )}
          </div>

          {/* Orta: Düz uppercase 4 aşamalı navigasyon */}
          {currentStage !== undefined && (
            <div className="flex h-full items-center justify-center">
              <StageStepper
                currentStage={currentStage}
                maxReachedStage={maxReachedStage}
                onStageSelect={onStageSelect}
              />
            </div>
          )}

          {/* Sağ: Sade kayıt durumu + opsiyonel aksiyonlar */}
          <div className="flex shrink-0 items-center gap-3">
            {saveStatus !== undefined && <SaveStatusPill status={saveStatus} />}
            {headerRight}
          </div>
        </div>
      </header>

      <main
        className={[
          'flex-1 w-full',
          fullWidth
            ? 'max-w-none'
            : 'mx-auto max-w-5xl px-4 sm:px-6 py-8 sm:py-10',
          mainClassName,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {children}
      </main>
    </div>
  );
}
