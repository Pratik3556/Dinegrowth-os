import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAgencyAdmin } from '@/lib/agency/auth'
import { getCodebaseEmailCatalog } from '@/lib/agency/email-catalog'
import { sendEmail } from '@/lib/email/brevo'

const schema = z.object({
  to: z.string().trim().email(),
  templateId: z.string().min(1),
})

export async function POST(request: Request) {
  const admin = await getAgencyAdmin()
  if (!admin) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })

  const parsed = schema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Enter a valid recipient email.' }, { status: 400 })
  }

  const catalog = getCodebaseEmailCatalog()
  const tpl = catalog.find((t) => t.id === parsed.data.templateId)
  if (!tpl) {
    return NextResponse.json({ ok: false, error: 'Template not found.' }, { status: 404 })
  }

  const res = await sendEmail({
    to: parsed.data.to,
    subject: `[TEST] ${tpl.subject}`,
    html: tpl.html,
    kind: `test_${tpl.kind}`,
  })

  if (res.status === 'failed') {
    return NextResponse.json(
      { ok: false, error: res.error ?? 'Failed to send test email.' },
      { status: 500 },
    )
  }

  return NextResponse.json({ ok: true, status: res.status })
}
