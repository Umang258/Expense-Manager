import { addDays, format, subDays } from 'date-fns'

// Turns text such as "250 lunch yesterday" into the parts of a transaction

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'

// Matches whole words only, with an optional "on" in front
const phrase = (pattern) => new RegExp(`(?<!\\S)(on\\s+)?${pattern}(?!\\S)`, 'i')

function makeDate(year, month, day) {
  const date = new Date(year, month, day)
  return date.getMonth() === month && date.getDate() === day ? date : null
}

// Without a year, the most recent one is meant
function latest(now, month, day) {
  const date = makeDate(now.getFullYear(), month, day)
  return date && date > now ? makeDate(now.getFullYear() - 1, month, day) : date
}

function latestWeekday(now, name, last) {
  const ago = (now.getDay() - WEEKDAYS.findIndex((d) => d.startsWith(name.toLowerCase().slice(0, 3))) + 7) % 7
  return subDays(now, ago === 0 && last ? 7 : ago)
}

const monthIndex = (name) => MONTHS.indexOf(name.toLowerCase().slice(0, 3))
const NOT_DATES = ['1/2', '1/4', '3/4', '24/7']

// Each returns a date, or null if the text only looks like one
const DATES = [
  [phrase('(\\d{4})-(\\d{1,2})-(\\d{1,2})'), (now, [, , y, m, d]) => makeDate(+y, m - 1, +d)],
  [phrase('(\\d{1,2})[/-](\\d{1,2})[/-](\\d{4}|\\d{2})'), (now, [, , d, m, y]) => makeDate(y.length === 2 ? 2000 + +y : +y, m - 1, +d)],
  [phrase('(\\d{1,2})/(\\d{1,2})'), (now, [, on, d, m]) => (!on && NOT_DATES.includes(`${+d}/${+m}`) ? null : latest(now, m - 1, +d))],
  [phrase(`(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH}`), (now, [, , d, m]) => latest(now, monthIndex(m), +d)],
  [phrase(`${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?`), (now, [, , m, d]) => latest(now, monthIndex(m), +d)],
  [phrase('day before yesterday'), (now) => subDays(now, 2)],
  [phrase('(\\d{1,3})\\s+days?\\s+ago'), (now, [, , n]) => subDays(now, +n)],
  [phrase('(?:yesterday|last\\s+night)'), (now) => subDays(now, 1)],
  [phrase('today'), (now) => now],
  [phrase('tomorrow'), (now) => addDays(now, 1)],
  [phrase(`(last\\s+)?(${WEEKDAYS.join('|')})`), (now, [, , last, name]) => latestWeekday(now, name, last)],
  // Short names need a word in front, so that "sun cream" isn't a date
  [/(?<!\S)(on|last)\s+(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?!\S)/i, (now, [, word, name]) => latestWeekday(now, name, word.toLowerCase() === 'last')],
]

const NUMBER = '(\\d+(?:,\\d+)*(?:\\.\\d+)?|\\.\\d+)(k|\\s?lakhs?|\\s?lacs?)?'
const AMOUNTS = [
  // A number marked as money comes before any other number
  new RegExp(`(?<!\\S)(?:₹|rs\\.?|inr)\\s*${NUMBER}(?:/-)?(?!\\S)`, 'i'),
  new RegExp(`(?<!\\S)${NUMBER}\\s?(?:₹|rs\\.?|inr|rupees?|/-)(?!\\S)`, 'i'),
  new RegExp(`(?<!\\S)${NUMBER}(?!\\S)`, 'i'),
]

function toAmount([, number, unit = '']) {
  const factor = /k/i.test(unit) && !/l/i.test(unit) ? 1000 : unit ? 100000 : 1
  return Math.round(Number(number.replace(/,/g, '')) * factor * 100) / 100
}

const cut = (text, match) => `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`

// Returns the amount (null if there is none), date, note, and whether a + marked it as income
export function parseQuickAdd(input, now = new Date()) {
  let text = input.replace(/,(?!\d)/g, ' ').replace(/[.!\s]+$/, '')
  const plus = /(?<!\S)\+(?=\s*(?:₹|rs|inr|[\d.]))/i.exec(text)
  if (plus) text = cut(text, plus)

  let date = now
  for (const [pattern, read] of DATES) {
    const match = pattern.exec(text)
    const found = match && read(now, match)
    if (!found) continue
    date = found
    text = cut(text, match)
    break
  }

  let amount = null
  for (const pattern of AMOUNTS) {
    const match = pattern.exec(text)
    if (!match) continue
    amount = toAmount(match) || null
    text = cut(text, match)
    break
  }

  const note = text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:(?:i|spent|paid|for|on|at)\s+)+/i, '')
    .replace(/(?:(?:^|\s+)(?:spent|paid|for|on|at))+$/i, '')
  return { amount, date: format(date, 'yyyy-MM-dd'), note, plus: Boolean(plus) }
}

const IGNORED = new Set('a an and at by for from i in my of on or other paid spent the to with'.split(' '))
const wordsOf = (text) =>
  [...new Set(String(text || '').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u))].filter(
    (w) => w.length > 1 && !IGNORED.has(w) && !/^\d+$/.test(w)
  )

const INCOME_WORDS = new Set('salary income received earned freelance bonus dividend refund cashback'.split(' '))

// First guesses, until there are past transactions to learn from. Each line has words
// that may be in the category's name, then words that point to that category.
const HINTS = [
  ['food dining restaurant restaurants eating', 'breakfast lunch dinner snack snacks tea chai coffee pizza burger biryani restaurant cafe swiggy zomato'],
  ['grocery groceries', 'grocery groceries vegetables sabzi fruit fruits milk bread eggs rice atta kirana blinkit zepto bigbasket dmart'],
  ['transport travel commute', 'auto rickshaw taxi cab uber ola rapido bus train metro petrol diesel fuel parking toll'],
  ['shopping clothes', 'clothes shoes shirt jeans dress amazon flipkart myntra meesho'],
  ['utilities bills', 'electricity water gas wifi internet broadband recharge mobile bill'],
  ['healthcare health medical', 'doctor medicine medicines pharmacy hospital clinic dentist'],
  ['entertainment fun', 'movie movies cinema netflix hotstar spotify concert game games'],
  ['rent housing', 'rent'],
  ['salary', 'salary bonus'],
  ['freelance', 'freelance client'],
  ['investment investments', 'dividend interest'],
].map((line) => line.map((words) => words.split(' ')))

// The transactions added last come first. Server ids start with the time they were made.
function newestFirst(transactions) {
  const waiting = transactions.filter((t) => t.waiting).reverse()
  const saved = transactions.filter((t) => !t.waiting).sort((a, b) => (a.id < b.id ? 1 : -1))
  return [...waiting, ...saved]
}

function best(items, score) {
  let winner = null
  let top = 0
  for (const item of items) {
    const points = score(item)
    if (points > top) [winner, top] = [item, points]
  }
  return winner
}

// Finds the category for a note: first how the same note was filed before, then a
// category named in it, then past notes that share words with it, then common words
export function guessCategory({ note, plus }, transactions, categories) {
  const words = wordsOf(note)
  if (words.length === 0) return null
  const key = words.join(' ')
  const byId = new Map(categories.map((c) => [c.id, c]))
  const past = newestFirst(transactions.filter((t) => t.note && byId.has(t.categoryId) && (!plus || t.type === 'income')))
    .map((t) => ({ words: wordsOf(t.note), category: byId.get(t.categoryId) }))

  const same = past.find((p) => p.words.join(' ') === key)
  if (same) return same.category

  // Money coming in has to be clear from the text, so spending isn't saved as income by mistake
  const type = plus || words.some((w) => INCOME_WORDS.has(w)) ? 'income' : 'expense'
  const options = categories.filter((c) => c.type === type)
  const shared = (list) => list.filter((w) => words.includes(w)).length

  const named = best(options, (c) => shared(wordsOf(c.name)))
  if (named) return named

  const similar = best(
    past.filter((p) => p.category.type === type),
    (p) => shared(p.words) + shared(p.words) / (p.words.length + 1)
  )
  if (similar) return similar.category

  for (const [names, hints] of HINTS) {
    const category = shared(hints) && options.find((c) => wordsOf(c.name).some((w) => names.includes(w)))
    if (category) return category
  }
  return null
}
