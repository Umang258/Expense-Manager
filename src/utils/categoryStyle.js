export const CATEGORY_COLORS = ['#16a34a', '#0ea5e9', '#f59e0b', '#ec4899', '#8b5cf6', '#ef4444', '#eab308', '#14b8a6', '#f97316', '#64748b']

export const CATEGORY_ICONS = [
  '🛒', '🍽️', '☕', '🍕', '🚌', '🚗', '⛽', '✈️', '🏠', '💡', '📱', '💊', '🏥', '🎬', '🎮', '🛍️', '👕', '📚', '🎓', '💇',
  '🐾', '👶', '🎁', '🙏', '🏋️', '🔧', '💳', '🧾', '💼', '💻', '🏪', '📈', '🏦', '💰', '📦', '⭐',
]

// Colours by category name, for charts and bars
export const colorsByName = (categories) => Object.fromEntries(categories.filter((c) => c.color).map((c) => [c.name, c.color]))
