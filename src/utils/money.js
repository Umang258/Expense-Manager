// Money is added up in whole paise. Decimals such as 0.1 + 0.2 aren't exact in JavaScript.

// Returns null if the value isn't an amount that can be stored exactly
export function toMinor(value) {
  if (value === null || value === '' || typeof value === 'boolean') return null
  // Moving the decimal point in the text avoids 1.005 * 100 becoming 100.49999
  const minor = Math.round(Number(`${Number(value)}e2`))
  return Number.isSafeInteger(minor) ? minor : null
}

export const fromMinor = (minor) => minor / 100

export const sumAmounts = (amounts) => fromMinor(amounts.reduce((sum, a) => sum + (toMinor(a) ?? 0), 0))
