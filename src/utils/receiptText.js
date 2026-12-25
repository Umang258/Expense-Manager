// Finds the amount, date and shop in the text read from a receipt photo. It is only a
// first guess, which the user checks before saving.

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

const NUMBER = /(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(?![\d.,/%-]*\d)/gi

const amountsIn = (line) => [...line.matchAll(NUMBER)].map((m) => Number(m[1].replace(/,/g, ''))).filter((n) => n > 0 && n < 1e7)

function findAmount(lines) {
  // From the clearest wording to the least clear
  const wordings = [/grand\s*total|amount\s*(?:payable|due|paid)|net\s*(?:amount|payable|total)|total\s*(?:amount|payable|due|paid)/i, /\btotal\b/i]
  const other = /sub\s*-?\s*total|total\s*(?:qty|items?|quantity|tax|gst|discount|savings?)/i
  for (const wording of wordings) {
    const found = []
    lines.forEach((line, i) => {
      if (!wording.test(line) || other.test(line)) return
      const here = amountsIn(line.replace(/^.*?(?=total|amount|payable)/i, ''))
      // The number is sometimes read as a line of its own
      found.push(...(here.length ? here.slice(-1) : amountsIn(lines[i + 1] ?? '').slice(-1)))
    })
    if (found.length) return Math.max(...found)
  }
  // Otherwise the largest number that is written like a price
  const prices = lines.flatMap((line) => [...line.matchAll(/(?<![\d/.-])(\d[\d,]*\.\d{2})(?![\d/.-])/g)].map((m) => Number(m[1].replace(/,/g, ''))))
  return prices.length ? Math.max(...prices) : null
}

function findDate(text, today) {
  const patterns = [
    [/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/g, (m) => [m[1], m[2], m[3]]],
    [/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/g, (m) => [m[3], m[2], m[1]]],
    [/\b(\d{1,2})[\s-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,'-]*(\d{4}|\d{2})\b/gi, (m) => [m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, m[1]]],
    [/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2}),?\s+(\d{4})\b/gi, (m) => [m[3], MONTHS.indexOf(m[1].toLowerCase()) + 1, m[2]]],
  ]
  for (const [pattern, read] of patterns) {
    for (const match of text.matchAll(pattern)) {
      const [y, m, d] = read(match).map(Number)
      const date = new Date(Date.UTC(y < 100 ? 2000 + y : y, m - 1, d))
      if (Number.isNaN(date.getTime()) || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) continue
      const day = date.toISOString().slice(0, 10)
      if (day <= today && day >= '2000-01-01') return day
    }
  }
  return null
}

function findMerchant(lines) {
  const notNames = /invoice|receipt|\bbill\b|gst|phone|\btel\b|mobile|\bdate\b|\btime\b|welcome|thank|www\.|@|\bcash\b|original|duplicate|\bno\b\.?|order|table/i
  const line = lines.slice(0, 8).find((l) => (l.match(/\p{L}/gu) ?? []).length >= 3 && !notNames.test(l) && (l.match(/\d/g) ?? []).length < 4)
  return line ? line.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N})]+$/gu, '').slice(0, 60) : ''
}

export function parseReceipt(text, today) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  return { amount: findAmount(lines), date: findDate(text, today), merchant: findMerchant(lines) }
}
