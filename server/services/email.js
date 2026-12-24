import nodemailer from 'nodemailer'

const { SMTP_HOST, SMTP_USER, SMTP_PASS, EMAIL_FROM } = process.env
const SMTP_PORT = Number(process.env.SMTP_PORT) || 465

const from = { name: 'Expense Manager', address: EMAIL_FROM || SMTP_USER }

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
    from,
    to,
    subject: 'Reset your Expense Manager password',
    text: `We received a request to reset your Expense Manager password.\n\nOpen this link to choose a new one. It works once and expires in 1 hour:\n${link}\n\nIf you didn't ask for this, you can ignore this email.`,
    html: `<p>We received a request to reset your Expense Manager password.</p><p><a href="${link}">Choose a new password</a></p><p>The link works once and expires in 1 hour. If you didn't ask for this, you can ignore this email.</p>`,
  })
}

export async function sendReminderEmail(to, { userId, token }) {
  const home = appUrl()
  const off = `${home}/api/reminders/unsubscribe?user=${userId}&token=${token}`
  await transport.sendMail({
    from,
    to,
    subject: 'Did you spend anything today?',
    text: `You haven't added any income or expenses today. It only takes a minute:\n${home}\n\nNothing to add? You can ignore this email.\n\nTurn off these reminders:\n${off}`,
    html: `<p>You haven't added any income or expenses today. It only takes a minute.</p><p><a href="${home}">Open Expense Manager</a></p><p>Nothing to add? You can ignore this email.</p><p><small><a href="${off.replace('&', '&amp;')}">Turn off these reminders</a></small></p>`,
    headers: { 'List-Unsubscribe': `<${off}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  })
}
