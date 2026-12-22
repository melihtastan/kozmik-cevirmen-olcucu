import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

export interface FormFieldProps {
  id?: string;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: ReactNode | ((ids: { inputId: string; hintId?: string; errorId?: string }) => ReactNode);
}

export function FormField({
  id,
  label,
  hint,
  error,
  required = false,
  className = '',
  children,
}: FormFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;

  return (
    <div className={['flex flex-col gap-1.5', className].filter(Boolean).join(' ')}>
      <label
        htmlFor={inputId}
        className="text-sm font-semibold text-[var(--ink-high-contrast)] tracking-[-0.005em]"
      >
        {label}
        {required && (
          <span className="ml-1 text-[var(--semantic-error)]" aria-hidden="true">
            *
          </span>
        )}
      </label>

      {typeof children === 'function'
        ? children({ inputId, hintId, errorId })
        : children}

      {hint && !error && (
        <p id={hintId} className="text-xs leading-relaxed text-[var(--ink-muted)]">
          {hint}
        </p>
      )}

      {error && (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-medium leading-relaxed text-[var(--semantic-error)]"
        >
          {error}
        </p>
      )}
    </div>
  );
}

/* Keskin 3px Letterboxd/LinkedIn formu — konforlu 48px yükseklik, net focus sınırı, ağır glow yok */
const fieldBaseClasses = [
  'w-full rounded-[var(--radius-control)] border border-[var(--border-strong)]',
  'bg-[var(--bg-well)] text-[var(--ink-heading)] placeholder:text-[var(--ink-subtle)]',
  'text-[0.95rem] transition-colors duration-150',
  'hover:border-[var(--ink-muted)]',
  'focus:border-[var(--link-active)] focus:outline-none focus-visible:outline-none focus:ring-1 focus:ring-[var(--focus-ring)]',
  'disabled:opacity-50 disabled:cursor-not-allowed',
  'aria-[invalid=true]:border-[var(--semantic-error)] aria-[invalid=true]:focus:ring-[var(--semantic-error)]',
].join(' ');

export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(
  ({ hasError = false, className = '', ...props }, ref) => {
    return (
      <input
        ref={ref}
        aria-invalid={hasError || props['aria-invalid'] || undefined}
        className={[fieldBaseClasses, 'h-12 px-3.5', className]
          .filter(Boolean)
          .join(' ')}
        {...props}
      />
    );
  }
);

TextInput.displayName = 'TextInput';

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(
  ({ hasError = false, rows = 3, className = '', ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        rows={rows}
        aria-invalid={hasError || props['aria-invalid'] || undefined}
        className={[fieldBaseClasses, 'min-h-[96px] px-3.5 py-3 leading-relaxed resize-y', className]
          .filter(Boolean)
          .join(' ')}
        {...props}
      />
    );
  }
);

TextArea.displayName = 'TextArea';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  options?: SelectOption[];
  placeholder?: string;
  hasError?: boolean;
}

export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(
  (
    {
      options,
      placeholder,
      hasError = false,
      className = '',
      children,
      style,
      ...props
    },
    ref
  ) => {
    return (
      <div className="relative w-full">
        <select
          ref={ref}
          aria-invalid={hasError || props['aria-invalid'] || undefined}
          style={style}
          className={[
            fieldBaseClasses,
            'h-12 pl-3.5 pr-4 cursor-pointer',
            className,
          ]
            .filter(Boolean)
            .join(' ')}
          {...props}
        >
          {placeholder !== undefined && (
            <option value="" disabled className="bg-[var(--bg-elevated)] text-[var(--ink-subtle)]">
              {placeholder}
            </option>
          )}
          {options
            ? options.map((opt) => (
                <option
                  key={opt.value}
                  value={opt.value}
                  disabled={opt.disabled}
                  className="bg-[var(--bg-elevated)] text-[var(--ink-heading)]"
                >
                  {opt.label}
                </option>
              ))
            : children}
        </select>
      </div>
    );
  }
);

SelectField.displayName = 'SelectField';
