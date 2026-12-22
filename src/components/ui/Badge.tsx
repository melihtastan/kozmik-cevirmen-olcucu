import type { HTMLAttributes, ReactNode } from 'react';

export type BadgeTone =
  | 'neutral'
  | 'brand'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'archivist'
  | 'balanced'
  | 'localizer'
  | 'hybrid';

export type BadgeSize = 'sm' | 'md';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  size?: BadgeSize;
  dot?: boolean;
  /** True olduğunda minimal durum göstergesi olarak 9999px tam hap görünümü kullanır */
  pill?: boolean;
  icon?: ReactNode;
}

const toneClasses: Record<BadgeTone, string> = {
  neutral:
    'bg-[var(--bg-elevated)] text-[var(--ink-strong)] border-[var(--border-strong)]',
  brand:
    'bg-[var(--bg-panel-tint)] text-[var(--brand-tag)] border-[var(--brand-tag)]/35',
  success:
    'bg-[var(--semantic-success-bg)] text-[var(--semantic-success)] border-[var(--semantic-success)]/30',
  warning:
    'bg-[var(--semantic-warning-bg)] text-[var(--semantic-warning)] border-[var(--semantic-warning)]/30',
  danger:
    'bg-[var(--semantic-error-bg)] text-[var(--semantic-error)] border-[var(--semantic-error)]/30',
  info:
    'bg-[var(--semantic-info-bg)] text-[var(--semantic-info)] border-[var(--semantic-info)]/30',
  archivist:
    'bg-[var(--archetype-archivist-bg)] text-[var(--archetype-archivist)] border-[var(--archetype-archivist)]/30',
  balanced:
    'bg-[var(--archetype-balanced-bg)] text-[var(--archetype-balanced)] border-[var(--archetype-balanced)]/35',
  localizer:
    'bg-[var(--archetype-localizer-bg)] text-[var(--archetype-localizer)] border-[var(--archetype-localizer)]/30',
  hybrid:
    'bg-[var(--archetype-hybrid-bg)] text-[var(--archetype-hybrid)] border-[var(--archetype-hybrid)]/30',
};

const sizeClasses: Record<BadgeSize, string> = {
  sm: 'px-2 py-0.5 text-[11px] gap-1',
  md: 'px-2.5 py-1 text-[11px] gap-1.5',
};

export function Badge({
  tone = 'neutral',
  size = 'md',
  dot = false,
  pill = false,
  icon,
  className = '',
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={[
        'inline-flex items-center border font-semibold leading-none tracking-[0.04em] uppercase whitespace-nowrap',
        pill ? 'rounded-full' : 'rounded-[var(--radius-poster)]',
        toneClasses[tone],
        sizeClasses[size],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {dot && (
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full bg-current"
          aria-hidden="true"
        />
      )}
      {icon && (
        <span className="inline-flex shrink-0 items-center" aria-hidden="true">
          {icon}
        </span>
      )}
      <span>{children}</span>
    </span>
  );
}
