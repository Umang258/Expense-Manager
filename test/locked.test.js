// Runs every test of the on-device records again, with a PIN set
import 'fake-indexeddb/auto'

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
const { enableLock } = await import('../src/local/lock.js')
await enableLock('482913')
await import('./local.test.js')
