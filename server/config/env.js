const PLACEHOLDER = 'your-super-secret-jwt-key-change-in-production'

export const JWT_SECRET = process.env.JWT_SECRET

export const configError =
  !JWT_SECRET || JWT_SECRET === PLACEHOLDER ? 'JWT_SECRET is missing or still the example value' : null

if (configError) {
  console.error(
    `${configError}. Set a random one in server/.env, or in the Vercel project settings. Generate it with:\n` +
      '  node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"'
  )
  // On Vercel, app.js reports the problem and refuses every request instead
  if (!process.env.VERCEL) process.exit(1)
}
