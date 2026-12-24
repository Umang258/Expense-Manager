import { useState, useRef, useEffect } from 'react'

export default function Dropdown({
  value,
  onChange,
  options = [],
  placeholder = 'Select...',
  disabled = false,
  className = '',
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)
  const listRef = useRef(null)

  const selectedLabel = options.find((o) => o.value === value)?.label ?? placeholder

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Inside a scrolling form the list can open below the visible part
  useEffect(() => {
    if (open) listRef.current?.scrollIntoView({ block: 'nearest' })
  }, [open])

  const handleSelect = (opt) => {
    onChange(opt.value)
    setOpen(false)
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => !disabled && setOpen((o) => !o)}
        disabled={disabled}
        className={`
          w-full flex items-center justify-between gap-2
          px-4 py-3 pr-10
          rounded-xl
          border bg-app-elevated
          text-left text-sm font-medium
          shadow-sm
          transition-all duration-200
          disabled:opacity-60 disabled:cursor-not-allowed
          ${open
            ? 'border-[hsl(var(--color-primary))] ring-2 ring-[hsl(var(--color-primary)/0.2)]'
            : 'border-app hover:border-[hsl(var(--color-primary)/0.4)] hover:shadow-[0_0_0_3px_hsl(var(--color-primary)/0.06)]'
          }
        `}
      >
        <span className={value ? 'text-app' : 'text-app-subtle'}>{selectedLabel}</span>
        <svg
          className={`w-5 h-5 shrink-0 text-app-muted transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div
          ref={listRef}
          className="absolute z-50 w-full mt-1.5 py-1.5 rounded-xl bg-app-elevated border border-app-light shadow-app-lg overflow-y-auto max-h-60 animate-in fade-in slide-in-from-top-1 duration-150"
          role="listbox"
          style={{ boxShadow: '0 10px 40px -10px rgb(0 0 0 / 0.15)' }}
        >
          <div
            role="option"
            onClick={() => handleSelect({ value: '', label: placeholder })}
            className={`
              px-4 py-2.5 text-sm cursor-pointer transition-colors
              ${!value ? 'bg-app-primary-light text-app-primary font-medium' : 'text-app-muted hover:bg-app-muted'}
            `}
            style={!value ? { backgroundColor: 'hsl(var(--color-primary-light))', color: 'hsl(var(--color-primary))' } : {}}
          >
            {placeholder}
          </div>
          {options.map((opt) => (
            <div
              key={opt.value}
              role="option"
              aria-selected={value === opt.value}
              onClick={() => handleSelect(opt)}
              className={`
                px-4 py-2.5 text-sm cursor-pointer transition-colors
                ${value === opt.value
                  ? 'bg-app-primary-light text-app font-medium'
                  : 'text-app hover:bg-app-muted'
                }
              `}
              style={value === opt.value ? { backgroundColor: 'hsl(var(--color-primary-light))', color: 'hsl(var(--color-primary))' } : {}}
            >
              {opt.label}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
