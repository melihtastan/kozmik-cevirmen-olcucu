import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--brand-primary)] text-white border border-transparent hover:bg-[var(--brand-hover)] active:bg-[var(--brand-active)] shadow-[var(--shadow-control)] [text-shadow:0_1px_0_var(--brand-shadow)] font-bold rounded-[var(--radius-button)]',
  secondary:
    'bg-[var(--bg-panel-tint)] text-[var(--ink-high-contrast)] border border-[var(--border-strong)] hover:bg-[var(--bg-panel-hover)] hover:text-white active:bg-[var(--bg-elevated)] font-semibold rounded-[var(--radius-control)]',
  ghost:
    'bg-transparent text-[var(--ink-body)] border border-transparent hover:text-[var(--ink-heading)] hover:bg-[var(--bg-elevated)] active:bg-[var(--bg-panel-tint)] font-semibold rounded-[var(--radius-control)]',
  danger:
    'bg-[var(--semantic-error-bg)] text-[var(--semantic-error)] border border-[var(--semantic-error)]/35 hover:bg-[var(--semantic-error)]/20 active:bg-[var(--semantic-error)]/30 font-semibold rounded-[var(--radius-control)]',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-[13px] gap-1.5',
  md: 'h-[42px] px-5 text-sm gap-2',
  lg: 'h-12 px-6 text-[15px] gap-2.5',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      disabled = false,
      leftIcon,
      rightIcon,
      fullWidth = false,
      type = 'button',
      className = '',
      children,
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || loading;

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={[
          'inline-flex items-center justify-center leading-none tracking-[0.005em] whitespace-nowrap select-none',
          'transition-colors duration-150 cursor-pointer',
          'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none',
          variantClasses[variant],
          sizeClasses[size],
          fullWidth ? 'w-full' : '',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        {...props}
      >
        {loading ? (
          <Loader2
            className="h-4 w-4 shrink-0 animate-spin"
            aria-hidden="true"
          />
        ) : (
          leftIcon && (
            <span className="inline-flex shrink-0 items-center" aria-hidden="true">
              {leftIcon}
            </span>
          )
        )}
        <span>{children}</span>
        {!loading && rightIcon && (
          <span className="inline-flex shrink-0 items-center" aria-hidden="true">
            {rightIcon}
          </span>
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';
