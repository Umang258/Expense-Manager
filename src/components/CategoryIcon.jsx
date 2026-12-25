export default function CategoryIcon({ category, name = category?.name }) {
  const color = category?.color || '#64748b'
  return (
    <span aria-hidden="true" className="w-10 h-10 shrink-0 rounded-2xl flex items-center justify-center text-lg font-semibold" style={{ backgroundColor: `${color}26`, color }}>
      {category?.icon || name?.charAt(0).toUpperCase() || '?'}
    </span>
  )
}
