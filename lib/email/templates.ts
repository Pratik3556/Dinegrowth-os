import { escapeHtml } from '@/lib/security'
import { formatInr } from '@/lib/format'

type Email = { subject: string; html: string }

export const EMAIL_LOGO_URL = 'https://dinegrowth.in/logo.webp'

const PAPER = '#f7f5ef'
const INK = '#391314'
const MUTED = '#715c58'
const RED = '#880e16'
const LINE = '#e2d9d1'
const WHITE = '#ffffff'

function button(label: string, href: string, variant: 'primary' | 'outline' = 'primary') {
  const style =
    variant === 'primary'
      ? `background:${RED};color:${WHITE};border:1px solid ${RED};`
      : `background:transparent;color:${INK};border:1px solid ${INK};`
  return `<a href="${escapeHtml(href)}" style="display:inline-block;padding:12px 22px;border-radius:100px;font-weight:700;font-size:14px;text-decoration:none;${style}">${escapeHtml(label)}</a>`
}

function shell(inner: string, preheader: string): string {
  return `<!doctype html>
<html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DineGrowth</title></head>
<body style="margin:0;padding:0;background:${PAPER};font-family:Arial,Helvetica,sans-serif;color:${INK};">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};padding:28px 14px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td style="padding:0 4px 20px;">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="padding-right:10px;vertical-align:middle;">
      <img src="${EMAIL_LOGO_URL}" alt="DineGrowth" width="28" height="28" style="display:block;border-radius:7px;" />
    </td>
    <td style="vertical-align:middle;font-size:15px;font-weight:700;letter-spacing:-0.02em;color:${INK};">DineGrowth</td>
  </tr></table>
</td></tr>
<tr><td style="background:${WHITE};border:1px solid ${LINE};border-radius:19px;padding:30px 26px;">
${inner}
</td></tr>
<tr><td style="padding:18px 8px;font-size:12px;line-height:1.6;color:${MUTED};">
  Sent by DineGrowth OS · You are receiving this because you booked, enquired or opted in with this restaurant.
</td></tr>
</table>
</td></tr></table>
</body></html>`
}

function heading(text: string) {
  return `<h1 style="margin:0 0 14px;font-size:26px;line-height:1.12;letter-spacing:-0.045em;color:${INK};">${escapeHtml(text)}</h1>`
}

function p(text: string) {
  return `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:${INK};">${text}</p>`
}

function detailRows(rows: Array<[string, string]>) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;border:1px solid ${LINE};border-radius:12px;overflow:hidden;">${rows
    .map(
      ([k, v], i) =>
        `<tr><td style="padding:10px 14px;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;color:${MUTED};font-weight:700;width:42%;${i > 0 ? `border-top:1px solid ${LINE};` : ''}">${escapeHtml(k)}</td><td style="padding:10px 14px;font-size:14px;color:${INK};font-weight:600;${i > 0 ? `border-top:1px solid ${LINE};` : ''}">${escapeHtml(v)}</td></tr>`,
    )
    .join('')}</table>`
}

export function otpEmail(input: { code: string; link: string; expiresMinutes: number }): Email {
  const html = shell(
    `${heading('Your sign-in code')}
     ${p('Use this 6-digit code to sign in to DineGrowth OS. It expires in ' + input.expiresMinutes + ' minutes and works once.')}
     <div style="margin:18px 0;padding:18px;text-align:center;background:${PAPER};border:1px solid ${LINE};border-radius:12px;font-size:34px;letter-spacing:0.28em;font-weight:700;color:${INK};">${escapeHtml(input.code)}</div>
     ${p('Prefer a single tap? The secure link below signs you in on this device.')}
     <div style="margin:18px 0;">${button('Sign in to DineGrowth OS', input.link)}</div>
     ${p(`<span style="color:${MUTED};">Didn&apos;t request this? You can safely ignore this email.</span>`)}`,
    `Your DineGrowth OS sign-in code is ${input.code}`,
  )
  return { subject: `${input.code} is your DineGrowth OS sign-in code`, html }
}

export function bookingConfirmationEmail(input: {
  restaurantName: string
  guestName: string
  code: string
  dateLabel: string
  timeLabel: string
  partySize: number
  mapsUrl?: string | null
  restaurantPhone: string
}): Email {
  const html = shell(
    `${heading('Table confirmed')}
     ${p(`${escapeHtml(input.guestName)}, your table at <strong>${escapeHtml(input.restaurantName)}</strong> is booked. Show this reference at the door.`)}
     ${detailRows([
       ['Reference', input.code],
       ['Date', input.dateLabel],
       ['Time', input.timeLabel],
       ['Guests', String(input.partySize)],
       ['Restaurant', input.restaurantName],
     ])}
     ${p(`Need to change plans? Call the restaurant on <a href="tel:${escapeHtml(input.restaurantPhone)}" style="color:${RED};font-weight:700;">${escapeHtml(input.restaurantPhone)}</a>.`)}
     ${input.mapsUrl ? `<div style="margin:18px 0;">${button('Get directions', input.mapsUrl, 'outline')}</div>` : ''}`,
    `Your table on ${input.dateLabel} at ${input.timeLabel} is confirmed.`,
  )
  return { subject: `Booking confirmed — ${input.restaurantName}, ${input.dateLabel} at ${input.timeLabel}`, html }
}

export function bookingNotificationEmail(input: {
  restaurantName: string
  code: string
  guestName: string
  guestPhone: string
  guestEmail?: string | null
  partySize: number
  dateLabel: string
  timeLabel: string
  occasion?: string | null
  notes?: string | null
  source: string
}): Email {
  const rows: Array<[string, string]> = [
    ['Reference', input.code],
    ['Guest', input.guestName],
    ['Phone', input.guestPhone],
    ['Guests', String(input.partySize)],
    ['When', `${input.dateLabel} · ${input.timeLabel}`],
    ['Source', input.source],
  ]
  if (input.guestEmail) rows.push(['Email', input.guestEmail])
  if (input.occasion) rows.push(['Occasion', input.occasion])
  if (input.notes) rows.push(['Notes', input.notes])
  const html = shell(
    `${heading('New table booking')}
     ${p(`A new booking just landed at <strong>${escapeHtml(input.restaurantName)}</strong>.`)}
     ${detailRows(rows)}`,
    `${input.guestName} booked for ${input.partySize} on ${input.dateLabel} at ${input.timeLabel}`,
  )
  return { subject: `New booking: ${input.guestName} · ${input.partySize} guests · ${input.dateLabel}, ${input.timeLabel}`, html }
}

export function enquiryNotificationEmail(input: {
  restaurantName: string
  name: string
  phone: string
  email?: string | null
  kind: string
  preferredDate?: string | null
  partySize?: number | null
  message: string
}): Email {
  const rows: Array<[string, string]> = [
    ['Name', input.name],
    ['Phone', input.phone],
    ['Type', input.kind],
  ]
  if (input.email) rows.push(['Email', input.email])
  if (input.preferredDate) rows.push(['Preferred date', input.preferredDate])
  if (input.partySize) rows.push(['Guests', String(input.partySize)])
  rows.push(['Message', input.message])
  const html = shell(
    `${heading('New private dining enquiry')}
     ${p(`An enquiry is waiting on the Host desk for <strong>${escapeHtml(input.restaurantName)}</strong>.`)}
     ${detailRows(rows)}`,
    `${input.name} asked about ${input.kind.toLowerCase()}`,
  )
  return { subject: `Enquiry: ${input.kind} — ${input.name}`, html }
}

export function feedbackAlertEmail(input: {
  restaurantName: string
  guestName?: string | null
  guestPhone: string
  rating: number
  comment?: string | null
}): Email {
  const html = shell(
    `${heading('A guest needs a call back')}
     ${p(`A guest rated their recent visit to <strong>${escapeHtml(input.restaurantName)}</strong> <strong>${input.rating} out of 5</strong> and left private feedback. No public review was requested.`)}
     ${detailRows([
       ['Guest', input.guestName || 'Unnamed guest'],
       ['Phone', input.guestPhone],
       ['Rating', `${input.rating} / 5`],
       ['Feedback', input.comment || 'No comment left'],
     ])}
     ${p(`<span style="color:${MUTED};">Call within 24 hours to recover the relationship.</span>`)}`,
    `${input.guestName || 'A guest'} rated ${input.rating}/5 — please follow up privately.`,
  )
  return { subject: `${input.rating}/5 private feedback — call ${input.guestName || input.guestPhone}`, html }
}

export function reviewCheckinEmail(input: {
  restaurantName: string
  guestName: string
  reviewUrl: string
}): Email {
  const html = shell(
    `${heading('How was your visit?')}
     ${p(`Hi ${escapeHtml(input.guestName)}, thank you for dining at <strong>${escapeHtml(input.restaurantName)}</strong>. It takes one tap to tell us how it went.`)}
     <div style="margin:20px 0;">${button('Rate your visit', input.reviewUrl)}</div>
     ${p(`<span style="color:${MUTED};">If something was not right, we would rather hear it privately and fix it.</span>`)}`,
    `One tap to tell ${input.restaurantName} how your visit went.`,
  )
  return { subject: `How was your visit to ${input.restaurantName}?`, html }
}

export type DigestStats = {
  covers: number
  bookings: number
  newGuests: number
  enquiries: number
  reviewClicks: number
  vouchersRedeemed: number
  revenuePipelineInr?: number
  topChannel: { label: string; conversions: number } | null
}

export function weeklyDigestEmail(input: {
  restaurantName: string
  ownerName: string
  weekLabel: string
  stats: DigestStats
  baseUrl: string
}): Email {
  const { stats } = input
  const tile = (label: string, value: string) =>
    `<td width="50%" style="padding:6px;"><div style="border:1px solid ${LINE};border-radius:14px;padding:16px;background:${PAPER};"><div style="font-size:11px;text-transform:uppercase;letter-spacing:0.055em;font-weight:700;color:${MUTED};">${escapeHtml(label)}</div><div style="font-size:28px;font-weight:700;letter-spacing:-0.05em;margin-top:6px;color:${INK};">${escapeHtml(value)}</div></div></td>`
  const html = shell(
    `${heading('Your week in covers')}
     ${p(`Hi ${escapeHtml(input.ownerName)}, here is how <strong>${escapeHtml(input.restaurantName)}</strong> performed for ${escapeHtml(input.weekLabel)}.`)}
     <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;"><tr>${tile('Guests booked', String(stats.covers))}${tile('Bookings', String(stats.bookings))}</tr><tr>${tile('New guests captured', String(stats.newGuests))}${tile('Google review clicks', String(stats.reviewClicks))}</tr><tr>${tile('Vouchers redeemed', String(stats.vouchersRedeemed))}${tile('Open enquiries', String(stats.enquiries))}</tr></table>
     ${p(`Top channel this week: <strong>${escapeHtml(stats.topChannel ? `${stats.topChannel.label} (${stats.topChannel.conversions} bookings)` : 'Not enough tracked data yet')}</strong>`)}
     ${stats.revenuePipelineInr ? p(`Estimated direct-dine value from vouchers and bookings: <strong>${escapeHtml(formatInr(stats.revenuePipelineInr))}</strong>`) : ''}
     <div style="margin:20px 0;">${button('Open your dashboard', `${input.baseUrl}/dashboard`)}</div>`,
    `Covers, new guests and review clicks for ${input.weekLabel}.`,
  )
  return { subject: `Monday digest — ${input.restaurantName}, ${input.weekLabel}`, html }
}

export function teamInviteEmail(input: {
  restaurantName: string
  roleLabel: string
  inviterName: string
  inviteUrl: string
}): Email {
  const html = shell(
    `${heading(`You are invited to ${input.restaurantName}`)}
     ${p(`${escapeHtml(input.inviterName)} invited you to join <strong>${escapeHtml(input.restaurantName)}</strong> on DineGrowth OS as a <strong>${escapeHtml(input.roleLabel)}</strong>.`)}
     ${p('Sign in with this email address using a one-time code — no password to remember.')}
     <div style="margin:20px 0;">${button('Accept invitation', input.inviteUrl)}</div>
     ${p(`<span style="color:${MUTED};">This invitation link expires in 7 days.</span>`)}`,
    `${input.inviterName} invited you to ${input.restaurantName} as ${input.roleLabel}.`,
  )
  return { subject: `Invitation: join ${input.restaurantName} on DineGrowth OS`, html }
}

export function agencyPinResetEmail(input: {
  agencyName: string
  email: string
  code: string
  expiresMinutes: number
}): Email {
  const html = shell(
    `${heading('PIN recovery code')}
     ${p(`Use this 6-digit recovery code to reset the Agency PIN for <strong>${escapeHtml(input.email)}</strong>. It expires in ${input.expiresMinutes} minutes.`)}
     <div style="margin:18px 0;padding:18px;text-align:center;background:${PAPER};border:1px solid ${LINE};border-radius:12px;font-size:34px;letter-spacing:0.28em;font-weight:700;color:${INK};">${escapeHtml(input.code)}</div>
     ${p(`<span style="color:${MUTED};">If you didn&apos;t request a PIN reset, you can safely ignore this email.</span>`)}`,
    `Your ${input.agencyName} PIN reset code is ${input.code}`,
  )
  return { subject: `${input.code} — Reset your ${input.agencyName} PIN`, html }
}

export function clientAccountCreatedEmail(input: {
  restaurantName: string
  ownerName: string
  ownerEmail: string
  city: string
  planName: string
  loginUrl: string
  supportEmail: string
}): Email {
  const html = shell(
    `${heading(`Welcome, ${input.ownerName}`)}
     ${p(`Your outlet <strong>${escapeHtml(input.restaurantName)}</strong> (${escapeHtml(input.city)}) has been provisioned on the <strong>${escapeHtml(input.planName)}</strong> plan.`)}
     ${p(`No password was created. Open the sign-in page below, enter <strong>${escapeHtml(input.ownerEmail)}</strong>, and verify your one-time 6-digit email OTP to activate access.`)}
     <div style="margin:20px 0;">${button('Verify Email & Sign In', input.loginUrl)}</div>
     ${p(`<span style="color:${MUTED};">Need help? Contact ${escapeHtml(input.supportEmail)}.</span>`)}`,
    `Your ${input.restaurantName} account is ready on DineGrowth OS.`,
  )
  return { subject: `Your ${input.restaurantName} account is ready — verify your email to sign in`, html }
}

export function clientWelcomeResendEmail(input: {
  restaurantName: string
  ownerEmail: string
  planName: string
  loginUrl: string
  supportEmail: string
}): Email {
  const html = shell(
    `${heading('Your dashboard is ready')}
     ${p(`Open the link below, enter <strong>${escapeHtml(input.ownerEmail)}</strong>, and verify your one-time 6-digit email OTP to manage <strong>${escapeHtml(input.restaurantName)}</strong> (${escapeHtml(input.planName)}).`)}
     <div style="margin:20px 0;">${button('Verify Email & Sign In', input.loginUrl)}</div>
     ${p(`<span style="color:${MUTED};">Support: ${escapeHtml(input.supportEmail)}.</span>`)}`,
    `Sign in to ${input.restaurantName} using email OTP.`,
  )
  return { subject: `Sign in to ${input.restaurantName} — verify your email`, html }
}

export function quickSetupCompleteEmail(input: {
  restaurantName: string
  ownerName: string
  dashboardUrl: string
  qrStudioUrl: string
  floorMapUrl: string
  summaryRows: Array<[string, string]>
}): Email {
  const html = shell(
    `${heading('Your restaurant setup is done')}
     ${p(`${escapeHtml(input.ownerName)}, we finished setting up <strong>${escapeHtml(input.restaurantName)}</strong>. Everything below is saved and ready for service.`)}
     ${detailRows(input.summaryRows)}
     <div style="margin:20px 0;">
       ${button('Open Dashboard', input.dashboardUrl)}
       <span style="display:inline-block;width:8px;"></span>
       ${button('Open QR Studio', input.qrStudioUrl, 'outline')}
     </div>
     ${p(`Want to arrange tables? Open your <a href="${escapeHtml(input.floorMapUrl)}" style="color:${RED};font-weight:700;">Floor Map</a> anytime.`)}`,
    `${input.restaurantName} quick setup is complete — your tables, menu and tools are ready.`,
  )
  return { subject: `${input.restaurantName} setup is done — ready for service`, html }
}

export function bulkQrExportEmail(input: {
  restaurantName: string
  slug: string
  zone: string
  count: number
  includePosters: boolean
  downloadUrl: string
}): Email {
  const html = shell(
    `${heading('Your table QR kit is ready')}
     ${p(`Download <strong>${input.count} unique table QR ${input.includePosters ? 'posters & SVGs' : 'SVGs'}</strong> for <strong>${escapeHtml(input.restaurantName)}</strong> (${escapeHtml(input.zone)}).`)}
     <div style="margin:20px 0;">${button('Download ZIP archive', input.downloadUrl)}</div>
     ${p(`<span style="color:${MUTED};">Each QR points to a unique <code>/r/${escapeHtml(input.slug)}/dine-…</code> URL protected by your rotating 4-digit table PIN. This link stays active for 7 days.</span>`)}`,
    `Your ${input.count} table QR codes for ${input.restaurantName} are ready.`,
  )
  return { subject: `Your ${input.count} table QR codes for ${input.restaurantName} are ready`, html }
}

export function renewalReminderEmail(input: {
  restaurantName: string
  planName: string
  amountInr: number
  dueDateLabel: string
  isTrial: boolean
  supportEmail: string
}): Email {
  const headline = input.isTrial
    ? `Trial ending on ${input.dueDateLabel}`
    : `Renewal due on ${input.dueDateLabel}`
  const html = shell(
    `${heading(headline)}
     ${p(`This is a friendly reminder that <strong>${escapeHtml(input.restaurantName)}</strong> (${escapeHtml(input.planName)}) ${input.isTrial ? 'trial period ends' : 'subscription renews'} on <strong>${escapeHtml(input.dueDateLabel)}</strong>.`)}
     ${detailRows([
       ['Outlet', input.restaurantName],
       ['Plan', input.planName],
       ['Due date', input.dueDateLabel],
       ['Amount', formatInr(input.amountInr)],
     ])}
     ${p(`<span style="color:${MUTED};">Questions or ready to upgrade? Reply or write to ${escapeHtml(input.supportEmail)}.</span>`)}`,
    `${input.restaurantName}: ${headline}`,
  )
  return { subject: `${headline} — ${input.restaurantName}`, html }
}

export function agencyInvoiceEmail(input: {
  invoiceNumber: string
  restaurantName: string
  periodLabel: string
  totalInr: number
  invoiceUrl: string
  supportEmail: string
}): Email {
  const html = shell(
    `${heading(`Invoice ${input.invoiceNumber}`)}
     ${p(`Your GST invoice for <strong>${escapeHtml(input.restaurantName)}</strong> (${escapeHtml(input.periodLabel)}) is ready.`)}
     ${detailRows([
       ['Invoice', input.invoiceNumber],
       ['Period', input.periodLabel],
       ['Total (incl. GST)', formatInr(input.totalInr)],
     ])}
     <div style="margin:20px 0;">${button('View / Print Invoice', input.invoiceUrl)}</div>
     ${p(`<span style="color:${MUTED};">Billing support: ${escapeHtml(input.supportEmail)}.</span>`)}`,
    `Invoice ${input.invoiceNumber} — ${formatInr(input.totalInr)}`,
  )
  return { subject: `Invoice ${input.invoiceNumber} — ${input.restaurantName} (${formatInr(input.totalInr)})`, html }
}

export function infrastructureAlertEmail(input: {
  agencyName: string
  agencyUrl: string
  alerts: Array<{ severity: 'warning' | 'critical'; title: string; message: string }>
}): Email {
  const hasCritical = input.alerts.some((a) => a.severity === 'critical')
  const badgeColor = hasCritical ? '#b91c1c' : '#b45309'
  const itemsHtml = input.alerts
    .map(
      (a) =>
        `<div style="margin:0 0 10px;padding:12px 14px;border:1px solid ${LINE};border-left:4px solid ${a.severity === 'critical' ? '#b91c1c' : '#d97706'};border-radius:10px;background:${PAPER};">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:${a.severity === 'critical' ? '#b91c1c' : '#b45309'};">${escapeHtml(a.severity)}</div>
          <div style="margin-top:3px;font-size:14px;font-weight:700;color:${INK};">${escapeHtml(a.title)}</div>
          <div style="margin-top:3px;font-size:13px;line-height:1.5;color:${MUTED};">${escapeHtml(a.message)}</div>
        </div>`,
    )
    .join('')

  const count = input.alerts.length
  const headline = hasCritical
    ? `Critical infrastructure alert (${count})`
    : `Infrastructure warning (${count})`

  const html = shell(
    `<div style="display:inline-block;padding:4px 10px;border-radius:999px;background:${badgeColor};color:${WHITE};font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:12px;">${escapeHtml(input.agencyName)}</div>
     ${heading(headline)}
     ${p('One or more connected services crossed a monitoring threshold or reported an outage.')}
     <div style="margin:18px 0;">${itemsHtml}</div>
     <div style="margin:20px 0;">${button('Open Infrastructure Health', input.agencyUrl)}</div>`,
    `${headline} — ${input.alerts[0]?.title ?? ''}`,
  )
  return { subject: `[${hasCritical ? 'CRITICAL' : 'WARNING'}] ${headline}`, html }
}
