import nodemailer from 'nodemailer'

const { SMTP_HOST, SMTP_USER, SMTP_PASS, EMAIL_FROM } = process.env
const SMTP_PORT = Number(process.env.SMTP_PORT) || 465

export const emailConfigured = Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS)

const transport = emailConfigured
  ? nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_PORT === 465,
      requireTLS: true,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    })
  : null

// Never built from request headers, which an attacker could use to redirect the link
function appUrl() {
  const { APP_URL, VERCEL_ENV, VERCEL_BRANCH_URL, VERCEL_PROJECT_PRODUCTION_URL } = process.env
  if (VERCEL_ENV === 'preview' && VERCEL_BRANCH_URL) return `https://${VERCEL_BRANCH_URL}`
  if (APP_URL) return APP_URL.replace(/\/+$/, '')
  if (VERCEL_PROJECT_PRODUCTION_URL) return `https://${VERCEL_PROJECT_PRODUCTION_URL}`
  return 'http://localhost:5173'
}

// The token goes after # so that it is not sent to servers or saved in their logs
export const resetLink = (token) => `${appUrl()}/reset-password#token=${token}`

export async function sendPasswordResetEmail(to, token) {
  const link = resetLink(token)
  await transport.sendMail({
    from: { name: 'Expense Manager', address: EMAIL_FROM || SMTP_USER },
    to,
    subject: 'Reset your Expense Manager password',
    text: `We received a request to reset your Expense Manager password.\n\nOpen this link to choose a new one. It works once and expires in 1 hour:\n${link}\n\nIf you didn't ask for this, you can ignore this email.`,
    html: `<p>We received a request to reset your Expense Manager password.</p><p><a href="${link}">Choose a new password</a></p><p>The link works once and expires in 1 hour. If you didn't ask for this, you can ignore this email.</p>`,
  })
}
