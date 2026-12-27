import { db } from '@/lib/db'
import { messageLogs } from '@/lib/db/schema'

export type SendWhatsAppInput = {
  to: string
  body: string
  recipientName?: string | null
  recipientEmail?: string | null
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

/** WhatsApp automation is currently marked Coming soon — always returns false. */
export function whatsappIsConfigured(): boolean {
  return false
}

/** Logs outbound WhatsApp automation intents without sending (feature coming soon). */
export async function sendWhatsApp(input: SendWhatsAppInput): Promise<SendWhatsAppResult> {
  try {
    await db.insert(messageLogs).values({
      restaurantId: input.restaurantId ?? null,
      channel: 'whatsapp',
      kind: input.kind,
      toAddress: input.to.replace(/\D/g, ''),
      guestId: input.guestId ?? null,
      bookingId: input.bookingId ?? null,
      status: 'dry_run',
      provider: 'coming_soon',
      bodyPreview: input.body.slice(0, 240),
    })
  } catch {
    /* non-fatal */
  }
  return { status: 'dry_run' }
}
