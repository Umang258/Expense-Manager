import { decimalsOf, getMainCurrency } from './currencies.js'

// Money is added up in the smallest unit of its currency, such as paise. Decimals such as
// 0.1 + 0.2 aren't exact in JavaScript. Without a currency, the profile's main one is used.

// Returns null if the value isn't an amount that can be stored exactly
export function toMinor(value, currency = getMainCurrency()) {
  if (value === null || value === '' || typeof value === 'boolean') return null
  // Moving the decimal point in the text avoids 1.005 * 100 becoming 100.49999
  const minor = Math.round(Number(`${Number(value)}e${decimalsOf(currency)}`))
  return Number.isSafeInteger(minor) ? minor : null
}

export const fromMinor = (minor, currency = getMainCurrency()) => minor / 10 ** decimalsOf(currency)

export const sumAmounts = (amounts) => fromMinor(amounts.reduce((sum, a) => sum + (toMinor(a) ?? 0), 0))
