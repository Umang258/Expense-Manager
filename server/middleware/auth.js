import User from '../models/User.js'
import { sendError } from '../utils/log.js'
import { readTokens, verifyToken } from '../utils/session.js'

export async function authMiddleware(req, res, next) {
  const tokens = readTokens(req)
  if (tokens.length === 0) return res.status(401).json({ error: 'Authentication required' })
  try {
    for (const session of tokens.map(verifyToken).filter(Boolean)) {
      const user = await User.findById(session.userId).select('-password')
      // Sessions from before a password reset stop working
      if (!user || (user.passwordChangedAt && session.issued < user.passwordChangedAt.getTime())) continue
      req.user = user
      req.session = session
      return next()
    }
  } catch (err) {
    // A database problem must not sign anyone out
    return sendError(req, res, err)
  }
  res.status(401).json({ error: 'Invalid or expired token' })
}
