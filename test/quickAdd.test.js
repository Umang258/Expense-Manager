import assert from 'node:assert/strict'
import { test } from 'node:test'
import { guessCategory, parseQuickAdd } from '../src/utils/quickAdd.js'

const now = new Date(2026, 11, 25, 9) // a Friday
const parse = (text) => {
  const { amount, note, date } = parseQuickAdd(text, now)
  return [amount, note, date]
}

test('reads the amount, note and date in any order', () => {
  const expected = [250, 'lunch', '2026-12-24']
  for (const text of ['250 lunch yesterday', 'lunch 250 yesterday', 'yesterday lunch 250', 'Spent ₹250 on lunch yesterday.']) {
    assert.deepEqual(parse(text), expected, text)
  }
  assert.deepEqual(parse('250'), [250, '', '2026-12-25'])
})

test('reads different ways to write an amount', () => {
  const amounts = {
    '₹1,250.50 shoes': 1250.5, 'rs 40 tea': 40, 'Rs.40 tea': 40, '40rs tea': 40, '40/- tea': 40, '1.5k shoes': 1500,
    '1,20,000 bike': 120000, '2 lakh car': 200000, '2 coffee ₹120': 120, '7up 40': 40, '+500 gift': 500, '0.1 x': 0.1,
  }
  for (const [text, amount] of Object.entries(amounts)) assert.equal(parseQuickAdd(text, now).amount, amount, text)
  for (const text of ['', 'lunch', '0 lunch', '-50 lunch', '25 dec lunch']) assert.equal(parseQuickAdd(text, now).amount, null, text)
})

test('reads different ways to write a date', () => {
  const dates = {
    '90 bus today': '2026-12-25', '90 bus tomorrow': '2026-12-26', '90 bus day before yesterday': '2026-12-23',
    '90 bus 3 days ago': '2026-12-22', '90 bus last night': '2026-12-24', '90 bus on monday': '2026-12-21',
    '90 bus friday': '2026-12-25', '90 bus last friday': '2026-12-18', '90 bus on sat': '2026-12-19',
    '90 bus 20 dec': '2026-12-20', '90 bus Dec 20th': '2026-12-20', '90 bus 20/12': '2026-12-20', '90 bus on 1/2': '2026-02-01',
    '90 bus 28 dec': '2025-12-28', '90 bus 5/11/25': '2025-11-05', '90 bus 2026-11-05': '2026-11-05',
  }
  for (const [text, date] of Object.entries(dates)) assert.deepEqual(parse(text), [90, 'bus', date], text)
})

test('leaves text alone that only looks like a date', () => {
  assert.deepEqual(parse('90 1/2 kg paneer'), [90, '1/2 kg paneer', '2026-12-25'])
  assert.deepEqual(parse('90 sun cream'), [90, 'sun cream', '2026-12-25'])
  assert.deepEqual(parse('90 bus 31/2'), [90, 'bus 31/2', '2026-12-25'])
  assert.deepEqual(parse('90 दूध'), [90, 'दूध', '2026-12-25'])
})

const categories = [
  { id: 'food', name: 'Food & Dining', type: 'expense' },
  { id: 'shop', name: 'Shopping', type: 'expense' },
  { id: 'other', name: 'Other', type: 'expense' },
  { id: 'salary', name: 'Salary', type: 'income' },
  { id: 'gift', name: 'Gift', type: 'income' },
]
const guess = (text, past = []) => guessCategory(parseQuickAdd(text, now), past, categories)?.id ?? null
const filed = (id, note, categoryId, extra) => ({ id, note, categoryId, type: categories.find((c) => c.id === categoryId)?.type, ...extra })

test('guesses the category without any history', () => {
  assert.equal(guess('250 lunch'), 'food')
  assert.equal(guess('250 food for party'), 'food')
  assert.equal(guess('50000 salary'), 'salary')
  assert.equal(guess('250 other things'), null)
  assert.equal(guess('250'), null)
})

test('only saves as income when the text is clear about it', () => {
  assert.equal(guess('500 gift for mom'), null)
  assert.equal(guess('+500 gift from mom'), 'gift')
})

test('learns from how notes were filed before', () => {
  assert.equal(guess('300 swiggy', [filed('1', 'Swiggy', 'shop')]), 'shop', 'history beats the built-in words')
  assert.equal(guess('300 asha', [filed('1', 'asha', 'food'), filed('2', 'asha', 'shop')]), 'shop', 'the newest wins')
  assert.equal(guess('300 asha', [filed('2', 'asha', 'shop'), filed('a-b', 'asha', 'food', { waiting: true })]), 'food')
  assert.equal(guess('300 asha party', [filed('1', 'party with ravi', 'shop'), filed('2', 'Asha', 'food')]), 'food', 'the closest note wins')
  assert.equal(guess('300 दूध', [filed('1', 'दूध', 'food')]), 'food')
  assert.equal(guess('300 asha', [filed('1', 'asha', 'deleted')]), null)
  assert.equal(guess('300 tuition', [filed('1', 'tuition', 'gift')]), 'gift', 'the same note can be income')
})
