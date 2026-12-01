import { useId } from 'react';

export default function Input({
  label,
  helperText,
  error,
  id,
  className = '',
  ...props
}) {
  const generatedId = useId();
  const inputId = id || generatedId;

  return (
    <div className="flex flex-col gap-1.5 w-full">
      {label && (
        <label
          htmlFor={inputId}
          className="text-sm font-medium text-[var(--text)]"
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`w-full min-h-[44px] px-3.5 py-2 text-[15px] bg-[var(--card)] text-[var(--text)] border rounded-[8px] placeholder:text-[var(--muted)] transition-colors ${
          error ? 'border-[var(--error)]' : 'border-[var(--border)] focus:border-[var(--accent)]'
        } ${className}`}
        aria-invalid={error ? 'true' : undefined}
        {...props}
      />
      {error ? (
        <p className="text-[13px] text-[var(--error)]">{error}</p>
      ) : helperText ? (
        <p className="text-[13px] text-[var(--muted)]">{helperText}</p>
      ) : null}
    </div>
  );
}
