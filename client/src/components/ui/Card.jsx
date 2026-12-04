export default function Card({ children, className = '', padding = 'p-6', ...props }) {
  return (
    <div
      className={`bg-[var(--card)] border border-[var(--border)] rounded-[12px] shadow-[var(--shadow-card)] ${padding} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
