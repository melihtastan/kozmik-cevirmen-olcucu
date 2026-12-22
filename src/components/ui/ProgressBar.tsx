export interface ProgressBarProps {
  value: number;
  max?: number;
  label?: string;
  /** Optional text displayed on the right (e.g. "3 / 9" or "%33") */
  valueText?: string;
  showValue?: boolean;
  size?: 'sm' | 'md';
  tone?: 'brand' | 'success' | 'info' | 'warning';
  className?: string;
}

const fillClasses: Record<NonNullable<ProgressBarProps['tone']>, string> = {
  brand: 'bg-[var(--brand-primary)]',
  success: 'bg-[var(--semantic-success)]',
  info: 'bg-[var(--link-active)]',
  warning: 'bg-[var(--semantic-warning)]',
};

export function ProgressBar({
  value,
  max = 100,
  label,
  valueText,
  showValue = false,
  size = 'sm',
  tone = 'brand',
  className = '',
}: ProgressBarProps) {
  const safeMax = max > 0 ? max : 100;
  const clamped = Math.max(0, Math.min(value, safeMax));
  const percent = Math.round((clamped / safeMax) * 100);
  const displayValue = valueText ?? `%${percent}`;

  return (
    <div className={['flex flex-col gap-1.5', className].filter(Boolean).join(' ')}>
      {(label || showValue) && (
        <div className="flex items-center justify-between gap-3">
          {label ? (
            <span className="text-xs font-medium text-[var(--ink-muted)]">
              {label}
            </span>
          ) : (
            <span />
          )}
          {showValue && (
            <span className="font-mono text-xs font-medium text-[var(--ink-strong)] tabular-nums">
              {displayValue}
            </span>
          )}
        </div>
      )}
      <div
        role="progressbar"
        aria-label={label ?? 'İlerleme'}
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuetext={displayValue}
        className={[
          /* Ultra ince 3px–4px editoryal ilerleme çizgisi */
          'w-full overflow-hidden rounded-[var(--radius-poster)] bg-[var(--border-subtle)]',
          size === 'sm' ? 'h-[3px]' : 'h-1',
        ].join(' ')}
      >
        <div
          className={[
            'h-full rounded-[var(--radius-poster)] transition-[width] duration-300 ease-out',
            fillClasses[tone],
          ].join(' ')}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
