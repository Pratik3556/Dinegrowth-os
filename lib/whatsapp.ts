import { db } from '@/lib/db'
import { messageLogs } from '@/lib/db/schema'

const ZACX_BASE_URL = 'https://api.zacx.io/v1'

export type ZacxTemplateInput = {
  name: string
  language?: string
  header?: { text?: string; url?: string; filename?: string }
  body?: string[]
  buttons?: string[]
}

export type SendWhatsAppInput = {
  to: string
  body: string
  recipientName?: string | null
  recipientEmail?: string | null
  restaurantId?: string | null
  kind: string
  guestId?: string | null
  bookingId?: string | null
  template?: ZacxTemplateInput
}

export type SendWhatsAppResult = {
  status: 'sent' | 'dry_run' | 'failed'
  messageId?: string
  error?: string
  provider?: 'zacx'
}

function getZacxConfig() {
  const apiKey = process.env.ZACX_API_KEY?.trim() || ''
  const wabaNumber = (process.env.ZACX_WABA_NUMBER?.trim() || '').replace(/\D/g, '')
  return { apiKey, wabaNumber }
}

/** Normalizes Indian / international phone numbers to digits with country code (no leading +). */
export function normalizeZacxPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 10) return `91${digits}`
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`
  return digits
}

export function zacxIsConfigured(): boolean {
  const { apiKey, wabaNumber } = getZacxConfig()
  return Boolean(apiKey && wabaNumber)
}

/** Back-compat alias used by health/dashboard checks. */
export function whatsappIsConfigured(): boolean {
  return zacxIsConfigured()
}

export function getZacxWabaDisplay(): string | null {
  const { wabaNumber } = getZacxConfig()
  if (!wabaNumber) return null
  return `+${wabaNumber}`
}

async function logWhatsApp(input: SendWhatsAppInput, result: SendWhatsAppResult) {
  try {
    await db.insert(messageLogs).values({
      restaurantId: input.restaurantId ?? null,
      channel: 'whatsapp',
      kind: input.kind,
      toAddress: normalizeZacxPhone(input.to),
      guestId: input.guestId ?? null,
      bookingId: input.bookingId ?? null,
      status: result.status,
      provider: 'zacx',
      providerMessageId: result.messageId ?? null,
      bodyPreview: input.body.slice(0, 240),
      error: result.error ?? null,
    })
  } catch (error) {
    console.log('[zacx] log write failed:', (error as Error).message)
  }
}

/** Checks whether the 24-hour customer service window is active for a contact on Zacx. */
export async function checkZacxChatWindow(phone: string): Promise<'active' | 'inactive' | 'unknown'> {
  const { apiKey, wabaNumber } = getZacxConfig()
  if (!apiKey || !wabaNumber) return 'unknown'
  const cleanPhone = normalizeZacxPhone(phone)
  if (!cleanPhone) return 'unknown'
  try {
    const url = `${ZACX_BASE_URL}/chat/active?wabaNumber=${encodeURIComponent(wabaNumber)}&phoneNumber=${encodeURIComponent(cleanPhone)}`
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(8_000),
      cache: 'no-store',
    })
    if (!res.ok) return 'unknown'
    const json = (await res.json()) as { status?: string; data?: { status?: string } }
    if (json.data?.status === 'active') return 'active'
    if (json.data?.status === 'inactive') return 'inactive'
    return 'unknown'
  } catch {
    return 'unknown'
  }
}

/** Fetches the live Zacx workspace wallet credit balance (INR). */
export async function getZacxWalletBalance(): Promise<{ balance: number; currency: string } | null> {
  const { apiKey } = getZacxConfig()
  if (!apiKey) return null
  try {
    const res = await fetch(`${ZACX_BASE_URL}/workspace/wallet_balance`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(8_000),
      cache: 'no-store',
    })
    if (!res.ok) return null
    const json = (await res.json()) as {
      status?: string
      data?: { balance?: number; currency?: string }
    }
    if (json.status === 'success' && typeof json.data?.balance === 'number') {
      return {
        balance: json.data.balance,
        currency: json.data.currency ?? 'INR',
      }
    }
    return null
  } catch {
    return null
  }
}

/** Polls delivery status of a sent Zacx message using its WhatsApp messageId (wamid). */
export async function getZacxMessageStatus(messageId: string): Promise<string | null> {
  const { apiKey } = getZacxConfig()
  if (!apiKey || !messageId) return null
  try {
    const res = await fetch(
      `${ZACX_BASE_URL}/message/status?messageId=${encodeURIComponent(messageId)}`,
      {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(8_000),
        cache: 'no-store',
      },
    )
    if (!res.ok) return null
    const json = (await res.json()) as { data?: { status?: string } }
    return json.data?.status ?? null
  } catch {
    return null
  }
}

/**
 * Primary WhatsApp sender powered by Zacx Public API v1 (single central number for all restaurants).
 * - Uses free-form `type: "text"` by default (works inside an active 24h chat window — great for live testing!).
 * - Uses `type: "template"` automatically whenever `input.template` is supplied (works anytime!).
 */
export async function sendWhatsApp(input: SendWhatsAppInput): Promise<SendWhatsAppResult> {
  const { apiKey, wabaNumber } = getZacxConfig()
  const toPhone = normalizeZacxPhone(input.to)

  if (!apiKey || !wabaNumber) {
    const result: SendWhatsAppResult = {
      status: 'dry_run',
      provider: 'zacx',
      error: 'Add ZACX_API_KEY and ZACX_WABA_NUMBER in environment settings to send live messages.',
    }
    await logWhatsApp(input, result)
    console.log(`[zacx] unconfigured (${input.kind}) -> ${toPhone}: ${input.body.slice(0, 80)}`)
    return result
  }

  if (!toPhone || toPhone.length < 10) {
    const result: SendWhatsAppResult = {
      status: 'failed',
      provider: 'zacx',
      error: 'Invalid recipient phone number.',
    }
    await logWhatsApp(input, result)
    return result
  }

  const recipient: Record<string, string> = { phoneNumber: toPhone }
  if (input.recipientName?.trim()) recipient.name = input.recipientName.trim().slice(0, 80)
  if (input.recipientEmail?.trim()) recipient.email = input.recipientEmail.trim().slice(0, 120)

  const payload: Record<string, unknown> = input.template
    ? {
        wabaNumber,
        recipient,
        type: 'template',
        template: {
          name: input.template.name,
          language: input.template.language ?? 'en',
          ...(input.template.header ? { header: input.template.header } : {}),
          ...(input.template.body?.length ? { body: input.template.body } : {}),
          ...(input.template.buttons?.length ? { buttons: input.template.buttons } : {}),
        },
      }
    : {
        wabaNumber,
        recipient,
        type: 'text',
        text: input.body,
      }

  try {
    const response = await fetch(`${ZACX_BASE_URL}/message/send`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12_000),
    })

    const data = (await response.json().catch(() => ({}))) as {
      status?: string
      code?: string
      message?: string
      data?: { messageId?: string }
    }

    if (!response.ok || data.status === 'error') {
      const msg = data.message || `Zacx HTTP ${response.status}`
      const result: SendWhatsAppResult = {
        status: 'failed',
        provider: 'zacx',
        error: data.code ? `${data.code}: ${msg}`.slice(0, 220) : msg.slice(0, 220),
      }
      await logWhatsApp(input, result)
      return result
    }

    const result: SendWhatsAppResult = {
      status: 'sent',
      provider: 'zacx',
      messageId: data.data?.messageId,
    }
    await logWhatsApp(input, result)
    return result
  } catch (error) {
    const result: SendWhatsAppResult = {
      status: 'failed',
      provider: 'zacx',
      error: (error as Error).message.slice(0, 200),
    }
    await logWhatsApp(input, result)
    return result
  }
}
