export default function Card({ children, className = '', padding = 'p-6', ...props }) {
  return (
    <div
      className={`bg-[var(--card)] border border-[var(--border)] rounded-[12px] shadow-[0_1px_2px_rgba(17,24,39,0.04)] ${padding} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
