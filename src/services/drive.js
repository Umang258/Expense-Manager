// Backups in Google Drive. They go to the app's own hidden folder, and the permission asked
// for (drive.appdata) gives no access to any other file. Files are encrypted before they
// are sent. Google's sign-in script is only loaded for people who set this up.

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
const FILES = 'https://www.googleapis.com/drive/v3/files'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files'
const TIMEOUT = 30000
export const KEEP = 10 // older backups are removed after a new one is saved

export const driveAvailable = Boolean(CLIENT_ID)

// Kept in memory only, and valid for about an hour
let token = null
let loading = null

// Load this before the user presses a button, or the browser may block Google's window
export function loadGoogle() {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = resolve
    script.onerror = () => {
      loading = null
      script.remove()
      reject(new Error("Google couldn't be reached. Check your internet connection."))
    }
    document.head.append(script)
  })
  return loading
}

export async function signIn() {
  if (token && token.expires > Date.now()) return
  await loadGoogle()
  token = await new Promise((resolve, reject) => {
    const failed = () => reject(new Error('Google Drive was not connected.'))
    window.google.accounts.oauth2
      .initTokenClient({
        client_id: CLIENT_ID,
        scope: SCOPE,
        callback: (r) => (r.access_token && window.google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE) ? resolve({ value: r.access_token, expires: Date.now() + (r.expires_in - 60) * 1000 }) : failed()),
        error_callback: (err) => (err.type === 'popup_failed_to_open' ? reject(new Error("Your browser blocked Google's window. Allow pop-ups for this site, then try again.")) : failed()),
      })
      .requestAccessToken({ prompt: '' })
  })
}

// Takes back the app's permission. The backups stay in Drive.
export async function signOut() {
  await signIn()
  await new Promise((resolve) => window.google.accounts.oauth2.revoke(token.value, resolve))
  token = null
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function explain(status, reason) {
  if (status === 401) {
    token = null
    return 'Please connect to Google again.'
  }
  if (reason === 'storageQuotaExceeded') return 'Your Google Drive is full.'
  if (status === 404) return 'This backup is no longer in Google Drive.'
  return `Google Drive answered with an error (${status}).`
}

// Sends a request, and tries again up to three times if the problem may be temporary
async function request(send) {
  for (let attempt = 1; ; attempt++) {
    let response = null
    try {
      response = await send()
      if (response.ok) return response
    } catch {
      // No connection, or no answer in time
    }
    if (attempt === 3 || (response && response.status !== 429 && response.status < 500)) {
      if (!response) throw new Error("Google Drive couldn't be reached. Check your internet connection.")
      const body = await response.json().catch(() => null)
      throw new Error(explain(response.status, body?.error?.errors?.[0]?.reason))
    }
    await wait(1000 * attempt)
  }
}

const call = (url, options = {}) =>
  request(() => fetch(url, { signal: AbortSignal.timeout(TIMEOUT), ...options, headers: { Authorization: `Bearer ${token.value}`, ...options.headers } }))

// fetch can't report the progress of an upload
const put = (url, body, onProgress) =>
  new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total)
    xhr.onload = () => resolve({ ok: xhr.status < 300, status: xhr.status, json: async () => JSON.parse(xhr.responseText) })
    xhr.onerror = reject
    xhr.send(body)
  })

const sha256 = async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('')

// Newest first
export async function listBackups() {
  const query = new URLSearchParams({ spaces: 'appDataFolder', orderBy: 'createdTime desc', pageSize: '100', fields: 'files(id,name,size,createdTime,sha256Checksum)' })
  return (await (await call(`${FILES}?${query}`)).json()).files
}

export const deleteBackup = (id) => call(`${FILES}/${id}`, { method: 'DELETE' })

// Always adds a new file. Earlier backups are never written over.
export async function uploadBackup(contents, onProgress) {
  const body = new TextEncoder().encode(contents)
  const start = await call(`${UPLOAD}?uploadType=resumable&fields=id,sha256Checksum`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/json' },
    body: JSON.stringify({ name: `expense-manager-backup-${new Date().toISOString().slice(0, 16)}.json`, parents: ['appDataFolder'] }),
  })
  const saved = await (await request(() => put(start.headers.get('Location'), body, onProgress))).json()
  if (saved.sha256Checksum !== (await sha256(body))) {
    await deleteBackup(saved.id).catch(() => {})
    throw new Error('The backup was damaged on the way, so it was removed again. Please try once more.')
  }
  const old = (await listBackups()).slice(KEEP)
  for (const file of old) await deleteBackup(file.id)
}

export async function downloadBackup({ id, sha256Checksum }) {
  const bytes = await (await call(`${FILES}/${id}?alt=media`, { signal: AbortSignal.timeout(TIMEOUT * 4) })).arrayBuffer()
  if (sha256Checksum && (await sha256(bytes)) !== sha256Checksum) throw new Error('The backup was damaged on the way. Please try again.')
  return new TextDecoder().decode(bytes)
}
