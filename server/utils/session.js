import jwt from 'jsonwebtoken'
import { JWT_SECRET } from '../config/env.js'

const LIFETIME = 7 * 24 * 60 * 60 // seconds

// The sign-in token is kept in a cookie that scripts on the page can't read, and that
// browsers don't send with requests made by other sites. "__Host-" makes browsers refuse
// it unless it is secure and belongs to exactly this address. It needs HTTPS.
const secure = Boolean(process.env.VERCEL)
const NAME = secure ? '__Host-session' : 'session'
const options = { httpOnly: true, secure, sameSite: 'strict', path: '/' }

export function startSession(res, userId) {
  const token = jwt.sign({ userId }, JWT_SECRET, { expiresIn: LIFETIME })
  res.cookie(NAME, token, { ...options, maxAge: LIFETIME * 1000 })
}

// Moves a token the browser had stored itself into the cookie. It doesn't last any longer.
export function keepSession(res, { token, expires }) {
  res.cookie(NAME, token, { ...options, expires })
}

export const endSession = (res) => res.clearCookie(NAME, options)

// Every token sent with a request. Versions of the app from before December 2026 kept it in
// the browser's storage, and sent it in a header.
export function readTokens(req) {
  const cookie = (req.headers.cookie ?? '').split('; ').find((c) => c.startsWith(`${NAME}=`))
  const header = req.headers.authorization
  return [cookie?.slice(NAME.length + 1), header?.startsWith('Bearer ') && header.slice(7)].filter(Boolean)
}

export function verifyToken(token) {
  try {
    const { userId, iat, exp } = jwt.verify(token, JWT_SECRET)
    return { token, userId, issued: iat * 1000, expires: new Date(exp * 1000) }
  } catch {
    return null
  }
}
