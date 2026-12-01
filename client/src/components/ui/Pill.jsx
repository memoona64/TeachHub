const TONES = {
  neutral: 'bg-[#F3F4F6] text-[#374151] border-[#E5E7EB]',
  accent: 'bg-[#CCFBF1]/50 text-[#0F766E] border-[#99F6E4]',
  ai: 'bg-[var(--ai-bg)] text-[#3730A3] border-[var(--ai-border)]',
  success: 'bg-[#DCFCE7] text-[var(--success)] border-[#BBF7D0]',
  warning: 'bg-[#FEF3C7] text-[var(--warning)] border-[#FDE68A]',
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
