import { convertReceipts, emptyVault, eraseEverything, fillVault, hasVaultKey, readLock, setVaultKey, writeLock } from './db.js'

// The PIN lock. Records are encrypted with one random key. That key is stored only in
// encrypted form: once for the PIN, and once for fingerprint or face unlock if it is on.

export const MIN_LENGTH = 6
const ITERATIONS = 600000 // makes guessing the PIN slow
const TRIES = 'unlockTries'
const FREE_TRIES = 5

const AES = { name: 'AES-GCM', length: 256 }
const random = (length) => crypto.getRandomValues(new Uint8Array(length))

async function keyFromPin(pin, salt, iterations) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material, AES, false, ['wrapKey', 'unwrapKey'])
}

async function keyFromSecret(secret) {
  const material = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey'])
  const info = new TextEncoder().encode('expense-manager unlock')
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info }, material, AES, false, ['wrapKey', 'unwrapKey'])
}

async function wrap(vaultKey, wrappingKey) {
  const iv = random(12)
  return { iv, wrapped: await crypto.subtle.wrapKey('raw', vaultKey, wrappingKey, { name: 'AES-GCM', iv }) }
}

const unwrap = ({ iv, wrapped }, wrappingKey, extractable = false) =>
  crypto.subtle.unwrapKey('raw', wrapped, wrappingKey, { name: 'AES-GCM', iv }, 'AES-GCM', extractable, ['encrypt', 'decrypt'])

async function wrapWithPin(vaultKey, pin) {
  const salt = random(16)
  return { salt, iterations: ITERATIONS, ...(await wrap(vaultKey, await keyFromPin(pin, salt, ITERATIONS))) }
}

function checkNewPin(pin) {
  if (pin.length < MIN_LENGTH) throw new Error(`Use at least ${MIN_LENGTH} digits or characters`)
  if (/^(.)\1*$/.test(pin) || '01234567890'.includes(pin) || '09876543210'.includes(pin)) throw new Error('This PIN is too easy to guess')
}

// ---- State for the screens ----

let state = { enabled: false, locked: false, passkey: false, digits: true }
const listeners = new Set()
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('records-lock')
channel?.unref?.() // lets the tests end

export const getLockState = () => state
export function onLockChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export async function refreshLock() {
  const lock = await readLock()
  state = { enabled: Boolean(lock), locked: Boolean(lock) && !hasVaultKey(), passkey: Boolean(lock?.passkey), digits: lock?.digits ?? true }
  listeners.forEach((fn) => fn())
}

// Other tabs start again, because their key or their records may be out of date
const announce = () => channel?.postMessage('changed')
export const onLockChangedElsewhere = (fn) => channel?.addEventListener('message', fn)

export function lockNow() {
  if (!state.enabled) return
  setVaultKey(null)
  state = { ...state, locked: true }
  listeners.forEach((fn) => fn())
}

// ---- PIN ----

const readTries = () => JSON.parse(localStorage.getItem(TRIES) || '{"count":0,"until":0}')

// Checks a PIN, and waits longer after each wrong one past the first few
async function openWithPin(pin, extractable = false) {
  const tries = readTries()
  const wait = Math.ceil((tries.until - Date.now()) / 1000)
  if (wait > 0) throw new Error(`Too many wrong attempts. Try again in ${wait > 90 ? `${Math.ceil(wait / 60)} minutes` : `${wait} seconds`}.`)
  const lock = await readLock()
  if (!lock) throw new Error('No PIN is set')
  try {
    const vaultKey = await unwrap(lock.pin, await keyFromPin(pin, lock.pin.salt, lock.pin.iterations), extractable)
    localStorage.removeItem(TRIES)
    return { lock, vaultKey }
  } catch {
    const count = tries.count + 1
    const delay = count < FREE_TRIES ? 0 : Math.min(30000 * 2 ** (count - FREE_TRIES), 3600000)
    localStorage.setItem(TRIES, JSON.stringify({ count, until: Date.now() + delay }))
    throw new Error('Wrong PIN or password')
  }
}

export async function enableLock(pin) {
  checkNewPin(pin)
  const extractable = await crypto.subtle.generateKey(AES, true, ['encrypt', 'decrypt'])
  const lock = { digits: /^\d+$/.test(pin), pin: await wrapWithPin(extractable, pin) }
  // From here on, the app holds a copy that can't be read out
  const vaultKey = await unwrap(lock.pin, await keyFromPin(pin, lock.pin.salt, lock.pin.iterations))
  await fillVault(vaultKey, { ...lock, converting: true })
  await refreshLock()
  await encryptPhotos()
  announce()
}

// "converting" stays set until every photo is encrypted, so that it continues at the next
// unlock if the app is closed before that
async function encryptPhotos() {
  const { converting, ...lock } = await readLock()
  if (!converting) return
  await convertReceipts(true)
  await writeLock(lock)
}

const continuePhotos = () => encryptPhotos().catch((err) => console.error('Could not encrypt all photos:', err.message))

export async function unlock(pin) {
  setVaultKey((await openWithPin(pin)).vaultKey)
  await refreshLock()
  continuePhotos()
}

export async function changePin(oldPin, newPin) {
  const { lock, vaultKey } = await openWithPin(oldPin, true)
  checkNewPin(newPin)
  await writeLock({ ...lock, digits: /^\d+$/.test(newPin), pin: await wrapWithPin(vaultKey, newPin) })
  await refreshLock()
}

export async function disableLock(pin) {
  const { lock, vaultKey } = await openWithPin(pin)
  setVaultKey(vaultKey)
  await writeLock({ ...lock, converting: true })
  await convertReceipts(false)
  await emptyVault()
  await refreshLock()
  announce()
}

export async function eraseRecords() {
  await eraseEverything()
  localStorage.removeItem(TRIES)
  await refreshLock()
  announce()
}

// ---- Fingerprint or face ----
// The device gives the app a secret only after checking the person (the WebAuthn "prf"
// extension). Nothing about the fingerprint or face reaches the app.

// The Android app has its own way, set when it starts: possible(), seal(secret), open(sealed)
// and forget(). There the secret is random, and the phone keeps it encrypted until it has
// checked the person.
let device = null
export const setDeviceUnlock = (unlocker) => (device = unlocker)

export const passkeyPossible = async () =>
  device ? device.possible() : Boolean(await globalThis.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable?.().catch(() => false))

const NOT_SUPPORTED = "This browser or device can't unlock the app this way. You can keep using your PIN."

async function readPasskeySecret({ id, salt }) {
  const credential = await navigator.credentials.get({
    publicKey: {
      challenge: random(32),
      allowCredentials: [{ type: 'public-key', id, transports: ['internal'] }],
      userVerification: 'required',
      extensions: { prf: { eval: { first: salt } } },
    },
  })
  const secret = credential?.getClientExtensionResults().prf?.results?.first
  if (!secret) throw new Error(NOT_SUPPORTED)
  return secret
}

const cancelled = (err) => (err.name === 'NotAllowedError' ? new Error('Fingerprint or face unlock was cancelled') : err)

export async function enablePasskey(pin) {
  const { lock, vaultKey } = await openWithPin(pin, true)
  if (device) {
    const secret = random(32)
    const sealed = await device.seal(secret)
    await writeLock({ ...lock, passkey: { sealed, ...(await wrap(vaultKey, await keyFromSecret(secret))) } })
    return refreshLock()
  }
  try {
    const salt = random(32)
    const credential = await navigator.credentials.create({
      publicKey: {
        challenge: random(32),
        rp: { name: 'Expense Manager' },
        user: { id: random(16), name: 'Expense Manager on this device', displayName: 'Expense Manager on this device' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
        extensions: { prf: { eval: { first: salt } } },
      },
    })
    const prf = credential.getClientExtensionResults().prf
    if (!prf?.enabled) throw new Error(NOT_SUPPORTED)
    const passkey = { id: credential.rawId, salt }
    const secret = prf.results?.first ?? (await readPasskeySecret(passkey))
    await writeLock({ ...lock, passkey: { ...passkey, ...(await wrap(vaultKey, await keyFromSecret(secret))) } })
  } catch (err) {
    throw cancelled(err)
  }
  await refreshLock()
}

export async function unlockWithPasskey() {
  const { passkey } = await readLock()
  try {
    setVaultKey(await unwrap(passkey, await keyFromSecret(await (device ? device.open(passkey.sealed) : readPasskeySecret(passkey)))))
  } catch (err) {
    throw err.name === 'OperationError' ? new Error('That did not work. Use your PIN instead.') : cancelled(err)
  }
  await refreshLock()
  continuePhotos()
}

export async function disablePasskey() {
  const { passkey: _, ...lock } = await readLock()
  await writeLock(lock)
  await device?.forget()
  await refreshLock()
}
