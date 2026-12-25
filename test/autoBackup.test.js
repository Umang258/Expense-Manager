import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { before, test } from 'node:test'

const saved = new Map()
globalThis.localStorage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)), removeItem: (k) => saved.delete(k) }
const { localApi: api, setUp } = await import('../src/local/api.js')
const auto = await import('../src/local/autoBackup.js')
const { openBackup } = await import('../src/local/backup.js')
const lock = await import('../src/local/lock.js')

const files = []
const write = async (file) => { files.push(file) }
const day = (d, hour = 10) => new Date(2026, 11, d, hour, 5, 9)
const run = (now, options) => auto.runAutoBackup(write, { now, ...options })
const add = async (note) => {
  const [category] = await api.categories.list('expense')
  await api.transactions.create({ type: 'expense', amount: 1, categoryId: category.id, date: '2026-12-01', note })
}
const folder = { folder: 'content://folder', folderName: 'Backups' }

before(setUp)

test('a backup is made when one is due and something has changed', async () => {
  assert.equal(await run(day(1)), null) // not set up
  await auto.setUpAutoBackup({ ...folder, every: 'daily' })
  await add('first')
  assert.equal((await run(day(1))).lastDay, '2026-12-01')
  assert.equal(files[0].name, 'expense-manager-auto-2026-12-01-100509.json')
  assert.ok((await openBackup(files[0].contents)).data.transactions.some((t) => t.note === 'first'))
  await add('second')
  assert.equal(await run(day(1, 20)), null) // the same day
  assert.ok(await run(day(2)))
  assert.equal(await run(day(3)), null) // nothing changed
  assert.ok(await run(day(3), { force: true }))
  assert.equal(files.length, 3)
})

test('a failed backup is remembered, and tried again', async () => {
  await add('third')
  await assert.rejects(auto.runAutoBackup(async () => { throw new Error('No space') }, { now: day(5) }), /No space/)
  const settings = await auto.readAutoBackup()
  assert.deepEqual([settings.error, settings.lastDay], ['No space', '2026-12-03'])
  assert.equal((await run(day(5))).error, '')
})

test('settings changed during a backup are kept', async () => {
  await add('fourth')
  const result = await auto.runAutoBackup(async () => auto.setUpAutoBackup({ ...folder, every: 'weekly' }), { now: day(6) })
  assert.equal(result, null)
  assert.equal((await auto.readAutoBackup()).every, 'weekly')
  await auto.runAutoBackup(async () => auto.stopAutoBackup(), { now: day(7) })
  assert.equal(await auto.readAutoBackup(), null)
})

test('while the lock is on, no readable copy is written', async () => {
  await auto.setUpAutoBackup({ ...folder, every: 'daily' })
  await lock.enableLock('482913')
  const count = files.length
  await assert.rejects(run(day(8)), /need a password/)
  assert.equal(files.length, count)
  await assert.rejects(auto.setUpAutoBackup({ ...folder, every: 'daily' }), /Choose a password/)
  await assert.rejects(auto.setUpAutoBackup({ ...folder, every: 'daily', password: 'short' }), /at least 8/)
  await auto.setUpAutoBackup({ ...folder, every: 'daily', password: 'a long password' })
  assert.ok(await run(day(9)))
  const { contents } = files.at(-1)
  assert.deepEqual(await openBackup(contents), { locked: true })
  assert.ok((await openBackup(contents, 'a long password')).data.transactions.length > 0)
  assert.doesNotMatch(contents, /fourth/)
  lock.lockNow()
  assert.equal(await run(day(20)), null)
})
