import { forwardRef } from 'react'

const Select = forwardRef(({ className = '', children, ...props }, ref) => {
  return (
    <div className="relative group">
      <select
        ref={ref}
        className={`
          w-full appearance-none cursor-pointer
          px-4 py-3 pr-11
          rounded-xl
          border border-app bg-app-elevated
          text-app text-sm font-medium
          shadow-sm
          transition-all duration-200
          hover:border-[hsl(var(--color-primary)/0.4)] hover:shadow-[0_0_0_3px_hsl(var(--color-primary)/0.08)]
          focus:outline-none focus:ring-2 focus:ring-[hsl(var(--color-primary)/0.3)] focus:border-[hsl(var(--color-primary))]
          disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:border-app
          ${className}
        `}
        {...props}
      >
        {children}
      </select>
      <div
        className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-app-muted transition-transform duration-200 group-hover:text-app"
        aria-hidden
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>
    </div>
  )
})

Select.displayName = 'Select'

export default Select
