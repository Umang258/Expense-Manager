const PLACEHOLDER = 'your-super-secret-jwt-key-change-in-production'

export const JWT_SECRET = process.env.JWT_SECRET

if (!JWT_SECRET || JWT_SECRET === PLACEHOLDER) {
  console.error(
    'JWT_SECRET is missing or still the example value. Set a random one in server/.env. Generate it with:\n' +
      '  node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"'
  )
  process.exit(1)
}
