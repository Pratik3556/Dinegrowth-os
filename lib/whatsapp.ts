import { db } from '@/lib/db'
import { messageLogs } from '@/lib/db/schema'

export type SendWhatsAppInput = {
  to: string
  body: string
  restaurantId?: string | null
  kind: string
  guestId?: string | null
  bookingId?: string | null
}

export type SendWhatsAppResult = {
  status: 'sent' | 'dry_run' | 'failed'
  messageId?: string
  error?: string
}

export function whatsappIsConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID)
}

async function logWhatsApp(input: SendWhatsAppInput, result: SendWhatsAppResult) {
  try {
    await db.insert(messageLogs).values({
      restaurantId: input.restaurantId ?? null,
      channel: 'whatsapp',
      kind: input.kind,
      toAddress: input.to,
      guestId: input.guestId ?? null,
      bookingId: input.bookingId ?? null,
      status: result.status,
      provider: 'whatsapp_cloud',
      providerMessageId: result.messageId ?? null,
      bodyPreview: input.body.slice(0, 240),
      error: result.error ?? null,
    })
  } catch (error) {
    console.log('[v0] whatsapp log write failed:', (error as Error).message)
  }
}

/**
 * WhatsApp Cloud API text sender. Runs in sandbox dry-run mode when credentials are absent,
 * so automations and cron jobs can be verified end to end before going live.
 */
export async function sendWhatsApp(input: SendWhatsAppInput): Promise<SendWhatsAppResult> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID

  if (!token || !phoneNumberId) {
    const result: SendWhatsAppResult = { status: 'dry_run' }
    await logWhatsApp(input, result)
    console.log(`[v0] whatsapp dry-run (${input.kind}) -> ${input.to}: ${input.body.slice(0, 80)}`)
    return result
  }

  const version = process.env.WHATSAPP_GRAPH_VERSION ?? 'v21.0'
  try {
    const response = await fetch(`https://graph.facebook.com/${version}/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: input.to.replace(/\D/g, ''),
        type: 'text',
        text: { preview_url: false, body: input.body },
      }),
      signal: AbortSignal.timeout(10_000),
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      const result: SendWhatsAppResult = {
        status: 'failed',
        error: `Graph ${response.status}: ${detail.slice(0, 200)}`,
      }
      await logWhatsApp(input, result)
      return result
    }

    const data = (await response.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>
    }
    const result: SendWhatsAppResult = { status: 'sent', messageId: data.messages?.[0]?.id }
    await logWhatsApp(input, result)
    return result
  } catch (error) {
    const result: SendWhatsAppResult = { status: 'failed', error: (error as Error).message.slice(0, 200) }
    await logWhatsApp(input, result)
    return result
  }
}
