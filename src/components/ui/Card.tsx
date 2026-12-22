import { forwardRef, type HTMLAttributes } from 'react';

export type CardVariant = 'surface' | 'elevated' | 'well' | 'tinted' | 'flat';
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';
export type CardRadius =
  | 'none'
  | 'poster'
  | 'control'
  | 'panel'
  | 'card'
  | 'module'
  | 'lightbox';

export interface CardProps extends HTMLAttributes<HTMLElement> {
  variant?: CardVariant;
  padding?: CardPadding;
  radius?: CardRadius;
  as?: 'div' | 'section' | 'article' | 'aside';
}

const variantClasses: Record<CardVariant, string> = {
  surface: 'bg-[var(--bg-surface)] border border-[var(--border-subtle)]',
  elevated: 'bg-[var(--bg-elevated)] border border-[var(--border-strong)]',
  well: 'bg-[var(--bg-well)] border border-[var(--border-subtle)]',
  tinted: 'bg-[var(--bg-panel-tint)] border border-[var(--border-strong)]',
  flat: 'bg-transparent border-y border-[var(--border-subtle)]',
};

const paddingClasses: Record<CardPadding, string> = {
  none: 'p-0',
  sm: 'p-4',
  md: 'px-5 py-4 sm:px-6 sm:py-5',
  lg: 'px-6 py-5 sm:px-8 sm:py-6',
};

const flatPaddingClasses: Record<CardPadding, string> = {
  none: 'py-0',
  sm: 'py-4',
  md: 'py-5 sm:py-6',
  lg: 'py-6 sm:py-8',
};

const radiusClasses: Record<CardRadius, string> = {
  none: 'rounded-none',
  poster: 'rounded-[var(--radius-poster)]',
  control: 'rounded-[var(--radius-control)]',
  panel: 'rounded-[var(--radius-panel)]',
  card: 'rounded-[var(--radius-panel)]',
  module: 'rounded-[var(--radius-module)]',
  lightbox: 'rounded-[var(--radius-panel)]',
};

export const Card = forwardRef<HTMLElement, CardProps>(
  (
    {
      variant = 'surface',
      padding = 'md',
      radius = 'panel',
      as: Component = 'div',
      className = '',
      children,
      ...props
    },
    ref
  ) => {
    const isFlat = variant === 'flat';

    return (
      <Component
        ref={ref as never}
        className={[
          variantClasses[variant],
          isFlat ? flatPaddingClasses[padding] : paddingClasses[padding],
          isFlat ? 'rounded-none' : radiusClasses[radius],
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        {...props}
      >
        {children}
      </Component>
    );
  }
);

Card.displayName = 'Card';
