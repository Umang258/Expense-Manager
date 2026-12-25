export default function CategoryIcon({ category, name = category?.name }) {
  const color = category?.color || '#64748b'
  return (
    <span aria-hidden="true" className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-base font-semibold" style={{ backgroundColor: `${color}26`, color }}>
      {category?.icon || name?.charAt(0).toUpperCase() || '?'}
    </span>
  )
}
