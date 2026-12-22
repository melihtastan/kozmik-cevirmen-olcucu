import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Check } from 'lucide-react';

export interface ChipProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange' | 'onToggle'> {
  selected: boolean;
  onToggle?: (next: boolean) => void;
  /** 'checkbox' uses role="checkbox" + aria-checked; 'toggle' uses aria-pressed */
  mode?: 'checkbox' | 'toggle';
  showCheck?: boolean;
}

export const Chip = forwardRef<HTMLButtonElement, ChipProps>(
  (
    {
      selected,
      onToggle,
      onClick,
      mode = 'checkbox',
      showCheck = true,
      disabled = false,
      type = 'button',
      className = '',
      children,
      ...props
    },
    ref
  ) => {
    const ariaProps =
      mode === 'checkbox'
        ? { role: 'checkbox' as const, 'aria-checked': selected }
        : { 'aria-pressed': selected };

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled}
        {...ariaProps}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented && !disabled) {
            onToggle?.(!selected);
          }
        }}
        className={[
          /* LinkedIn/Pinterest 24px pill chip — 1px net kenarlık, sıfır drop-shadow */
          'inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border px-4 py-2 text-sm font-medium leading-none shadow-none',
          'transition-colors duration-150 cursor-pointer select-none',
          'disabled:opacity-50 disabled:cursor-not-allowed',
          selected
            ? 'bg-[var(--bg-panel-tint)] border-[var(--brand-tag)] text-[var(--ink-heading)] hover:bg-[var(--bg-panel-hover)]'
            : 'bg-transparent border-[var(--border-strong)] text-[var(--ink-body)] hover:text-[var(--ink-heading)] hover:border-[var(--ink-muted)] hover:bg-[var(--bg-surface)]',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        {...props}
      >
        {showCheck && selected && (
          <Check
            className="h-3.5 w-3.5 shrink-0 text-[var(--brand-tag)]"
            strokeWidth={2.5}
            aria-hidden="true"
          />
        )}
        <span>{children}</span>
      </button>
    );
  }
);

Chip.displayName = 'Chip';
