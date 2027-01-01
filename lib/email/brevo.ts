import { db } from '@/lib/db'
import { messageLogs } from '@/lib/db/schema'
import { htmlToPreview } from '@/lib/security'

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email'

export type SendEmailInput = {
  to: string
  toName?: string
  subject: string
  html: string
  replyTo?: { email: string; name?: string }
  restaurantId?: string | null
  kind: string
  guestId?: string | null
  bookingId?: string | null
}

export type SendEmailResult = {
  status: 'sent' | 'dry_run' | 'failed'
  messageId?: string
  error?: string
}

export type EmailAttachment = {
  name: string
  contentBase64: string
}

function resolveBrevoSender(): { email: string; name: string } {
  const rawEmail = process.env.BREVO_SENDER_EMAIL?.trim()
  // Never let a misconfigured brevosend.com address trigger Gmail DMARC rejections.
  const email =
    rawEmail && !rawEmail.toLowerCase().includes('brevosend.com')
      ? rawEmail
      : 'noreply@dinegrowth.in'
  const name = process.env.BREVO_SENDER_NAME?.trim() || 'DineGrowth'
  return { email, name }
}

/**
 * Sends a transactional email with binary attachments via Brevo v3.
 * Deliberately skips `message_logs` insertion when `skipLog: true` (e.g. daily PDF reports
 * where zero PDF data or report history should be written to Postgres).
 */
export async function sendEmailWithAttachment(input: {
  to: string[]
  subject: string
  html: string
  attachments: EmailAttachment[]
  skipLog?: boolean
}): Promise<SendEmailResult> {
  const apiKey = process.env.BREVO_API_KEY
  const { email: senderEmail, name: senderName } = resolveBrevoSender()

  if (!apiKey) {
    return { status: 'dry_run', error: 'BREVO_API_KEY is not configured.' }
  }
  if (input.to.length === 0) {
    return { status: 'failed', error: 'No recipient email addresses configured.' }
  }

  try {
    const response = await fetch(BREVO_ENDPOINT, {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: input.to.map((email) => ({ email })),
        subject: input.subject,
        htmlContent: input.html,
        attachment: input.attachments.map((a) => ({
          name: a.name,
          content: a.contentBase64,
        })),
      }),
      signal: AbortSignal.timeout(15_000),
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      return {
        status: 'failed',
        error: `Brevo ${response.status}: ${detail.slice(0, 200)}`,
      }
    }

    const data = (await response.json().catch(() => ({}))) as { messageId?: string }
    return { status: 'sent', messageId: data.messageId }
  } catch (error) {
    return { status: 'failed', error: (error as Error).message.slice(0, 200) }
  }
}

async function logEmail(input: SendEmailInput, result: SendEmailResult) {
  try {
    await db.insert(messageLogs).values({
      restaurantId: input.restaurantId ?? null,
      channel: 'email',
      kind: input.kind,
      toAddress: input.to,
      guestId: input.guestId ?? null,
      bookingId: input.bookingId ?? null,
      status: result.status,
      provider: 'brevo',
      providerMessageId: result.messageId ?? null,
      subject: input.subject,
      bodyPreview: htmlToPreview(input.html),
      error: result.error ?? null,
    })
  } catch (error) {
    console.log('[v0] message log write failed:', (error as Error).message)
  }
}

/**
 * Sends transactional email through Brevo v3. Without BREVO_API_KEY the message is logged as a
 * dry run so local previews never pretend a real email left the building.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = process.env.BREVO_API_KEY
  const { email: senderEmail, name: senderName } = resolveBrevoSender()

  if (!apiKey) {
    const result: SendEmailResult = { status: 'dry_run' }
    await logEmail(input, result)
    console.log(`[v0] email dry-run (${input.kind}) -> ${input.to}: ${input.subject}`)
    return result
  }

  try {
    const response = await fetch(BREVO_ENDPOINT, {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: input.to, ...(input.toName ? { name: input.toName } : {}) }],
        subject: input.subject,
        htmlContent: input.html,
        ...(input.replyTo ? { replyTo: input.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      const result: SendEmailResult = {
        status: 'failed',
        error: `Brevo ${response.status}: ${detail.slice(0, 200)}`,
      }
      await logEmail(input, result)
      return result
    }

    const data = (await response.json().catch(() => ({}))) as { messageId?: string }
    const result: SendEmailResult = { status: 'sent', messageId: data.messageId }
    await logEmail(input, result)
    return result
  } catch (error) {
    const result: SendEmailResult = { status: 'failed', error: (error as Error).message.slice(0, 200) }
    await logEmail(input, result)
    return result
  }
}
