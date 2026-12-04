const TONES = {
  neutral: 'bg-[var(--neutral-bg)] text-[var(--neutral-text)] border-[var(--neutral-border)]',
  accent: 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]',
  ai: 'bg-[var(--ai-bg)] text-[var(--ai-text)] border-[var(--ai-border)]',
  success: 'bg-[var(--success-bg)] text-[var(--success)] border-[var(--success-border)]',
  warning: 'bg-[var(--warning-bg)] text-[var(--warning)] border-[var(--warning-border)]',
};

export default function Pill({ children, tone = 'neutral', className = '' }) {
  const toneClass = TONES[tone] || TONES.neutral;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 text-xs font-medium rounded-full border ${toneClass} ${className}`}
    >
      {children}
    </span>
  );
}
