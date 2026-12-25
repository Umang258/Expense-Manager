export default function Brand({ className = '' }) {
  return (
    <span className={`flex items-center gap-2.5 font-display font-bold text-lg whitespace-nowrap ${className}`}>
      <svg viewBox="0 0 512 512" className="w-8 h-8 shrink-0" aria-hidden="true">
        <rect width="512" height="512" rx="150" fill="hsl(var(--color-primary))" />
        <path d="M176 144h160M176 216h160M176 144h52a72 72 0 0 1 0 144h-52l124 96" fill="none" stroke="#fff" strokeWidth="38" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {/* With a logout button there is no room for the name on the smallest phones */}
      <span className="max-[359px]:sr-only">Expense Manager</span>
    </span>
  )
}
