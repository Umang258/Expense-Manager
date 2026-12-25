const silent = process.env.LOG_LEVEL === 'silent'

// One line of JSON for each event, so the logs in Vercel can be searched and filtered.
// Never pass in emails, notes, amounts, tokens or whole addresses.
export function log(level, event, details = {}) {
  if (silent) return
  console[level === 'error' ? 'error' : 'log'](JSON.stringify({ time: new Date().toISOString(), level, event, ...details }))
}

// The path with ids taken out, and without what comes after "?", which can hold tokens
const cleanPath = (url) => url.split('?')[0].replace(/[0-9a-f]{24}/gi, ':id')

export function requestLog(req, res, next) {
  const start = process.hrtime.bigint()
  req.id = req.headers['x-vercel-id']
  // Written just before the reply is sent, as Vercel may pause the function afterwards
  const end = res.end
  res.end = function (...args) {
    const ms = Math.round(Number(process.hrtime.bigint() - start) / 1e6)
    const level = res.statusCode >= 500 ? 'error' : 'info'
    log(level, 'request', { id: req.id, method: req.method, path: cleanPath(req.originalUrl), status: res.statusCode, ms })
    return end.apply(this, args)
  }
  next()
}

// Replies to a request that failed. The details go to the log, not to the user.
export function sendError(req, res, err) {
  // Something in the request has the wrong form
  if (['CastError', 'ValidationError'].includes(err.name)) return res.status(400).json({ error: 'Some of the details are not valid' })
  log('error', 'failed', { id: req.id, method: req.method, path: cleanPath(req.originalUrl), name: err.name, message: err.message, stack: err.stack })
  res.status(500).json({ error: 'Something went wrong. Please try again.' })
}
