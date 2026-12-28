import {
  agencyInvoiceEmail,
  agencyPinResetEmail,
  bookingConfirmationEmail,
  bookingNotificationEmail,
  bulkQrExportEmail,
  clientAccountCreatedEmail,
  clientWelcomeResendEmail,
  enquiryNotificationEmail,
  feedbackAlertEmail,
  otpEmail,
  renewalReminderEmail,
  reviewCheckinEmail,
  teamInviteEmail,
  weeklyDigestEmail,
} from '@/lib/email/templates'

export type CodeEmailTemplate = {
  id: string
  kind: string
  name: string
  category: 'Auth & Security' | 'Bookings & Guests' | 'Agency & Team' | 'Reports & Exports'
  trigger: string
  recipient: string
  sourceFile: string
  subject: string
  html: string
}

/**
 * Generates live HTML previews directly from `lib/email/templates.ts` (all using `https://dinegrowth.in/logo.webp`).
 * Nothing is stored in the database — editing `lib/email/templates.ts` updates both real emails & this catalog automatically.
 */
export function getCodebaseEmailCatalog(): CodeEmailTemplate[] {
  const sampleBaseUrl = 'https://app.dinegrowth.in'
  const sampleRestaurant = 'Sample Bistro'

  const otp = otpEmail({
    code: '482913',
    link: `${sampleBaseUrl}/auth/verify?token=example`,
    expiresMinutes: 10,
  })

  const pinReset = agencyPinResetEmail({
    agencyName: 'DineGrowth Agency',
    email: 'prasun.sharm@gmail.com',
    code: '482913',
    expiresMinutes: 10,
  })

  const clientWelcome = clientAccountCreatedEmail({
    restaurantName: sampleRestaurant,
    ownerName: 'Aarav',
    ownerEmail: 'aarav@example.com',
    city: 'Mumbai',
    planName: 'Growth partnership',
    loginUrl: `${sampleBaseUrl}/login`,
    supportEmail: 'hello@dinegrowth.in',
  })

  const welcomeResend = clientWelcomeResendEmail({
    restaurantName: sampleRestaurant,
    ownerEmail: 'aarav@example.com',
    planName: 'Digital setup',
    loginUrl: `${sampleBaseUrl}/login`,
    supportEmail: 'hello@dinegrowth.in',
  })

  const bookingConfirm = bookingConfirmationEmail({
    restaurantName: sampleRestaurant,
    guestName: 'Aarav Mehta',
    code: 'DG-4821',
    dateLabel: 'Fri, 2 Jan',
    timeLabel: '8:00 PM',
    partySize: 4,
    mapsUrl: 'https://maps.google.com/?q=Mumbai',
    restaurantPhone: '+91 98765 43210',
  })

  const bookingNotify = bookingNotificationEmail({
    restaurantName: sampleRestaurant,
    code: 'DG-4821',
    guestName: 'Aarav Mehta',
    guestPhone: '+91 98765 43210',
    guestEmail: 'aarav@example.com',
    partySize: 4,
    dateLabel: 'Fri, 2 Jan',
    timeLabel: '8:00 PM',
    occasion: 'Birthday dinner',
    notes: 'Corner table near window',
    source: 'website',
  })

  const enquiryNotify = enquiryNotificationEmail({
    restaurantName: sampleRestaurant,
    name: 'Priya Sharma',
    phone: '+91 98765 11122',
    email: 'priya@example.com',
    kind: 'Private dining',
    preferredDate: '2027-01-12',
    partySize: 28,
    message: 'Looking for a set menu dinner for our team offsite next week.',
  })

  const feedbackAlert = feedbackAlertEmail({
    restaurantName: sampleRestaurant,
    guestName: 'Rohan Desai',
    guestPhone: '+91 98111 22334',
    rating: 2,
    comment: 'Starters took too long during peak hour.',
  })

  const reviewCheckin = reviewCheckinEmail({
    restaurantName: sampleRestaurant,
    guestName: 'Aarav',
    reviewUrl: `${sampleBaseUrl}/r/sample-bistro/review?b=DG-4821`,
  })

  const weeklyDigest = weeklyDigestEmail({
    restaurantName: sampleRestaurant,
    ownerName: 'Prasun',
    weekLabel: '22 Dec – 28 Dec 2026',
    baseUrl: sampleBaseUrl,
    stats: {
      covers: 142,
      bookings: 38,
      newGuests: 64,
      enquiries: 5,
      reviewClicks: 19,
      vouchersRedeemed: 7,
      revenuePipelineInr: 84500,
      topChannel: { label: 'Instagram QR', conversions: 16 },
    },
  })

  const teamInvite = teamInviteEmail({
    restaurantName: sampleRestaurant,
    roleLabel: 'Waiter',
    inviterName: 'Prasun Sharma',
    inviteUrl: `${sampleBaseUrl}/auth/verify?invite=example`,
  })

  const bulkQr = bulkQrExportEmail({
    restaurantName: sampleRestaurant,
    slug: 'sample-bistro',
    zone: 'Main Dining',
    count: 12,
    includePosters: true,
    downloadUrl: `${sampleBaseUrl}/dashboard/qr`,
  })

  const renewalReminder = renewalReminderEmail({
    restaurantName: sampleRestaurant,
    planName: 'Growth partnership',
    amountInr: 3499,
    dueDateLabel: 'Sun, 4 Jan 2027',
    isTrial: true,
    supportEmail: 'hello@dinegrowth.in',
  })

  const agencyInvoice = agencyInvoiceEmail({
    invoiceNumber: 'DG-INV-2026-001',
    restaurantName: sampleRestaurant,
    periodLabel: 'January 2027',
    totalInr: 4129,
    invoiceUrl: 'https://agency.dinegrowth.in/agency/billing',
    supportEmail: 'hello@dinegrowth.in',
  })

  return [
    {
      id: 'otp',
      kind: 'otp',
      name: 'Client Sign-in OTP',
      category: 'Auth & Security',
      trigger: 'User requests email login code on app.dinegrowth.in/login',
      recipient: 'Restaurant owner / staff',
      sourceFile: 'otpEmail()',
      subject: otp.subject,
      html: otp.html,
    },
    {
      id: 'agency_pin_reset',
      kind: 'agency_pin_reset',
      name: 'Agency PIN Reset Code',
      category: 'Auth & Security',
      trigger: 'Agency admin clicks "Forgot PIN?"',
      recipient: 'Verified Zero Trust email',
      sourceFile: 'agencyPinResetEmail()',
      subject: pinReset.subject,
      html: pinReset.html,
    },
    {
      id: 'client_account_created',
      kind: 'client_account_created',
      name: 'New Sub-Account Welcome',
      category: 'Agency & Team',
      trigger: 'Agency creates a new sub-account',
      recipient: 'New restaurant owner',
      sourceFile: 'clientAccountCreatedEmail()',
      subject: clientWelcome.subject,
      html: clientWelcome.html,
    },
    {
      id: 'client_account_welcome_resend',
      kind: 'client_account_welcome_resend',
      name: 'Resent Welcome Email',
      category: 'Agency & Team',
      trigger: 'Agency clicks "Resend welcome email"',
      recipient: 'Restaurant owner',
      sourceFile: 'clientWelcomeResendEmail()',
      subject: welcomeResend.subject,
      html: welcomeResend.html,
    },
    {
      id: 'team_invite',
      kind: 'team_invite',
      name: 'Staff Team Invitation',
      category: 'Agency & Team',
      trigger: 'Owner invites Manager, Host, Waiter, or Kitchen',
      recipient: 'Invited staff email',
      sourceFile: 'teamInviteEmail()',
      subject: teamInvite.subject,
      html: teamInvite.html,
    },
    {
      id: 'booking_confirmation',
      kind: 'booking_confirmation',
      name: 'Guest Booking Confirmed',
      category: 'Bookings & Guests',
      trigger: 'Guest completes direct table reservation',
      recipient: 'Diner (guest email)',
      sourceFile: 'bookingConfirmationEmail()',
      subject: bookingConfirm.subject,
      html: bookingConfirm.html,
    },
    {
      id: 'booking_notification',
      kind: 'booking_notification',
      name: 'Host New Booking Alert',
      category: 'Bookings & Guests',
      trigger: 'New online booking arrives',
      recipient: 'Restaurant inbox',
      sourceFile: 'bookingNotificationEmail()',
      subject: bookingNotify.subject,
      html: bookingNotify.html,
    },
    {
      id: 'enquiry_notification',
      kind: 'enquiry_notification',
      name: 'Private Dining Enquiry',
      category: 'Bookings & Guests',
      trigger: 'Guest submits catering / event enquiry',
      recipient: 'Restaurant inbox',
      sourceFile: 'enquiryNotificationEmail()',
      subject: enquiryNotify.subject,
      html: enquiryNotify.html,
    },
    {
      id: 'feedback_alert',
      kind: 'feedback_alert',
      name: 'Low-Rating Feedback Alert',
      category: 'Bookings & Guests',
      trigger: 'Guest submits private feedback ≤ 3★',
      recipient: 'Owner / manager',
      sourceFile: 'feedbackAlertEmail()',
      subject: feedbackAlert.subject,
      html: feedbackAlert.html,
    },
    {
      id: 'review_checkin',
      kind: 'review_checkin',
      name: 'Post-Visit Review Check-in',
      category: 'Bookings & Guests',
      trigger: 'T+2h hourly cron or manual send',
      recipient: 'Diner (guest email)',
      sourceFile: 'reviewCheckinEmail()',
      subject: reviewCheckin.subject,
      html: reviewCheckin.html,
    },
    {
      id: 'weekly_digest',
      kind: 'weekly_digest',
      name: 'Monday Weekly Digest',
      category: 'Reports & Exports',
      trigger: 'Monday 9:00 AM IST cron',
      recipient: 'Restaurant owner inbox',
      sourceFile: 'weeklyDigestEmail()',
      subject: weeklyDigest.subject,
      html: weeklyDigest.html,
    },
    {
      id: 'bulk_qr_export',
      kind: 'bulk_qr_export',
      name: 'Bulk QR Kit Export',
      category: 'Reports & Exports',
      trigger: 'Owner emails bulk QR kit from QR Studio',
      recipient: 'Chosen recipient email',
      sourceFile: 'bulkQrExportEmail()',
      subject: bulkQr.subject,
      html: bulkQr.html,
    },
    {
      id: 'renewal_reminder',
      kind: 'renewal_reminder',
      name: 'Trial / Renewal Reminder',
      category: 'Agency & Team',
      trigger: '7 days before trial end or subscription renewal',
      recipient: 'Agency & outlet owner',
      sourceFile: 'renewalReminderEmail()',
      subject: renewalReminder.subject,
      html: renewalReminder.html,
    },
    {
      id: 'agency_invoice',
      kind: 'agency_invoice',
      name: 'Agency GST Invoice',
      category: 'Reports & Exports',
      trigger: 'Agency issues or emails a GST invoice',
      recipient: 'Client billing email',
      sourceFile: 'agencyInvoiceEmail()',
      subject: agencyInvoice.subject,
      html: agencyInvoice.html,
    },
  ]
}
