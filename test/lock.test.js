import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { test } from 'node:test'

const saved = new Map()
globalThis.localStorage = {
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, String(v)),
  removeItem: (k) => saved.delete(k),
}

const { localApi: api, setUp } = await import('../src/local/api.js')
const { readAll, replaceAll } = await import('../src/local/backup.js')
const { receiptIds } = await import('../src/local/db.js')
const lock = await import('../src/local/lock.js')

const PIN = '482913'
const today = new Date().toISOString().slice(0, 10)

// Everything in the database, as someone who copied its files would see it
const rawContents = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open('expense-manager-local')
    request.onerror = () => reject(request.error)
    request.onsuccess = async () => {
      const db = request.result
      let text = ''
      for (const name of db.objectStoreNames) {
        const rows = await new Promise((r) => (db.transaction(name).objectStore(name).getAll().onsuccess = (e) => r(e.target.result)))
        text += JSON.stringify(rows, (k, v) => (v instanceof ArrayBuffer || ArrayBuffer.isView(v) ? Buffer.from(v.buffer ?? v).toString('latin1') : v))
      }
      db.close()
      resolve(text)
    }
  })

test('a PIN encrypts everything, and only it opens the records', async () => {
  await setUp()
  const food = (await api.categories.list('expense'))[0]
  const add = (note) => api.transactions.create({ type: 'expense', amount: 12.34, categoryId: food.id, date: today, note })
  const receiptId = await api.receipts.add(new Blob(['fake photo'], { type: 'image/webp' }))
  await api.transactions.create({ type: 'expense', amount: 1, categoryId: food.id, date: today, note: 'photo', receiptId })
  await add('secret lunch')
  assert.match(await rawContents(), /secret lunch/)
  assert.match(await rawContents(), /fake photo/)
  const before = await readAll()

  for (const weak of ['12345', '111111', '123456', '654321']) await assert.rejects(lock.enableLock(weak))
  await lock.enableLock(PIN)
  assert.doesNotMatch(await rawContents(), /secret lunch|Cash|1234|fake photo/)
  assert.deepEqual(await readAll(), before)
  assert.equal(await (await api.receipts.get(receiptId)).text(), 'fake photo')
  await add('later')
  assert.equal((await api.transactions.list()).length, 3)

  lock.lockNow()
  assert.equal(lock.getLockState().locked, true)
  await assert.rejects(api.transactions.list(), /locked/)
  await assert.rejects(add('no'), /locked/)
  await assert.rejects(api.receipts.get(receiptId), /locked/)
  await assert.rejects(lock.unlock('000001'), /Wrong/)
  await assert.rejects(api.transactions.list(), /locked/)
  await lock.unlock(PIN)
  assert.equal((await api.transactions.list()).length, 3)
})

test('changes at the same time are all kept', async () => {
  const food = (await api.categories.list('expense'))[0]
  const before = (await api.transactions.list()).length
  await Promise.all(Array.from({ length: 20 }, (_, i) => api.transactions.create({ type: 'expense', amount: 1, categoryId: food.id, date: today, note: `n${i}` })))
  assert.equal((await api.transactions.list()).length, before + 20)
  lock.lockNow()
  await lock.unlock(PIN)
  assert.equal((await api.transactions.list()).length, before + 20)
})

test('a failed change leaves the encrypted records as they were', async () => {
  const before = await readAll()
  const data = structuredClone(before)
  data.transactions = ['a', 'b'].map((id) => ({ ...before.transactions[0], id, recurringKey: 'same' }))
  await assert.rejects(async () => replaceAll(data), /twice/)
  assert.deepEqual(await readAll(), before)
})

test('the PIN can be changed, and wrong guesses have to wait', async () => {
  await assert.rejects(lock.changePin('wrong one', 'a longer password'), /Wrong/)
  await lock.changePin(PIN, 'a longer password')
  assert.equal(lock.getLockState().digits, false)
  lock.lockNow()
  for (let i = 0; i < 5; i++) await assert.rejects(lock.unlock(PIN), /Wrong/)
  await assert.rejects(lock.unlock('a longer password'), /Too many wrong attempts/)
  saved.clear()
  await lock.unlock('a longer password')
})

test("the Android app's fingerprint unlock opens the records, and nothing useful is stored", async () => {
  let kept
  let allowed = true
  lock.setDeviceUnlock({
    possible: async () => true,
    seal: async (secret) => { kept = secret; return { data: 'sealed', iv: 'iv' } },
    open: async (sealed) => {
      assert.deepEqual(sealed, { data: 'sealed', iv: 'iv' })
      if (!allowed) throw new Error('cancelled')
      return kept
    },
    forget: async () => { kept = null },
  })
  await assert.rejects(lock.enablePasskey('wrong one'), /Wrong/)
  await lock.enablePasskey('a longer password')
  assert.equal(lock.getLockState().passkey, true)
  assert.ok(!(await rawContents()).includes(Buffer.from(kept).toString('latin1')))
  lock.lockNow()
  allowed = false
  await assert.rejects(lock.unlockWithPasskey(), /cancelled/)
  await assert.rejects(api.transactions.list(), /locked/)
  allowed = true
  await lock.unlockWithPasskey()
  assert.ok((await api.transactions.list()).length > 0)
  await lock.disablePasskey()
  assert.equal(lock.getLockState().passkey, false)
  assert.equal(kept, null)
  lock.setDeviceUnlock(null)
})

test('turning the lock off brings the records back', async () => {
  const before = await readAll()
  await assert.rejects(lock.disableLock('nope'), /Wrong/)
  await lock.disableLock('a longer password')
  assert.deepEqual(await readAll(), before)
  assert.match(await rawContents(), /secret lunch/)
  assert.match(await rawContents(), /fake photo/)
  assert.equal(lock.getLockState().enabled, false)
})

test('a forgotten PIN: erasing gives an empty app', async () => {
  await lock.enableLock(PIN)
  lock.lockNow()
  await lock.eraseRecords()
  await setUp()
  assert.equal((await api.transactions.list()).length, 0)
  assert.equal((await api.accounts.list()).length, 1)
  assert.doesNotMatch(await rawContents(), /secret lunch/)
  assert.equal((await receiptIds()).length, 0)
})
