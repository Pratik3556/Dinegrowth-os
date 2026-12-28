import {
  bookingConfirmationEmail,
  bookingNotificationEmail,
  enquiryNotificationEmail,
  feedbackAlertEmail,
  otpEmail,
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
 * Generates live HTML previews directly from the codebase's email template functions.
 * Nothing is stored in the database — editing `lib/email/templates.ts` updates this viewer automatically.
 */
export function getCodebaseEmailCatalog(): CodeEmailTemplate[] {
  const sampleBaseUrl = 'https://app.dinegrowth.in'
  const sampleRestaurant = 'Sample Bistro'

  const otp = otpEmail({
    code: '482913',
    link: `${sampleBaseUrl}/auth/verify?token=example`,
    expiresMinutes: 10,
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

  return [
    {
      id: 'otp',
      kind: 'otp',
      name: 'Client Sign-in OTP',
      category: 'Auth & Security',
      trigger: 'User requests email login code on app.dinegrowth.in/login',
      recipient: 'Restaurant owner / staff',
      sourceFile: 'lib/email/templates.ts → otpEmail()',
      subject: otp.subject,
      html: otp.html,
    },
    {
      id: 'agency_pin_reset',
      kind: 'agency_pin_reset',
      name: 'Agency PIN Reset Code',
      category: 'Auth & Security',
      trigger: 'Agency admin clicks "Forgot PIN?" on agency.dinegrowth.in',
      recipient: 'Verified Zero Trust email',
      sourceFile: 'lib/agency/auth.ts → issueAgencyPinResetOtp()',
      subject: '482913 — Reset your DineGrowth Agency PIN',
      html: `<div style="font-family:Arial,sans-serif;max-width:460px;margin:24px auto;padding:24px;background:#f8f6f2;border-radius:12px;color:#241514">
        <p style="font-size:12px;color:#6f605b;margin:0 0 8px">DineGrowth Agency · PIN Reset</p>
        <h2 style="margin:0 0 10px;font-size:20px">Your recovery code</h2>
        <p style="font-size:32px;font-weight:700;letter-spacing:0.25em;font-family:monospace;margin:16px 0;color:#800e16">482913</p>
        <p style="font-size:13px;color:#6f605b;margin:0">Expires in 10 minutes. Use this code to set a new 6-digit PIN for your email.</p>
      </div>`,
    },
    {
      id: 'client_account_created',
      kind: 'client_account_created',
      name: 'New Sub-Account Welcome',
      category: 'Agency & Team',
      trigger: 'Agency creates a new restaurant sub-account',
      recipient: 'New restaurant owner',
      sourceFile: 'lib/agency/service.ts → createClientSubAccount()',
      subject: `Your ${sampleRestaurant} account is ready — verify your email to sign in`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:24px auto;padding:28px;background:#f8f6f2;border-radius:16px;color:#241514">
        <p style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#6f605b;margin:0 0 8px">DineGrowth OS · Account Created</p>
        <h2 style="margin:0 0 12px;font-size:24px">Welcome, Aarav</h2>
        <p style="font-size:14px;line-height:1.6;color:#4f413d;margin:0 0 16px">Your outlet <strong>${sampleRestaurant}</strong> (Mumbai) has been provisioned on the <strong>Growth partnership</strong> plan.</p>
        <p style="font-size:14px;line-height:1.6;color:#4f413d;margin:0 0 20px">To keep your account secure, no password was created. Simply open the sign-in page below, enter your email, and verify your one-time 6-digit email OTP to activate access.</p>
        <a href="${sampleBaseUrl}/login" style="display:inline-block;background:#800e16;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:999px">Verify Email &amp; Sign In</a>
        <p style="font-size:12px;color:#6f605b;margin:22px 0 0">Need help? Reply or contact hello@dinegrowth.in.</p>
      </div>`,
    },
    {
      id: 'client_account_welcome_resend',
      kind: 'client_account_welcome_resend',
      name: 'Resent Welcome Email',
      category: 'Agency & Team',
      trigger: 'Agency clicks "Send / resend welcome email" on outlet detail',
      recipient: 'Restaurant owner',
      sourceFile: 'app/api/agency/accounts/[id]/welcome/route.ts',
      subject: `Sign in to ${sampleRestaurant} — verify your email`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:24px auto;padding:28px;background:#f8f6f2;border-radius:16px;color:#241514">
        <p style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#6f605b;margin:0 0 8px">DineGrowth OS · Digital setup</p>
        <h2 style="margin:0 0 12px;font-size:22px">Your dashboard is ready</h2>
        <p style="font-size:14px;line-height:1.6;color:#4f413d;margin:0 0 18px">Open the link below, enter your email, and verify your one-time 6-digit email OTP to manage <strong>${sampleRestaurant}</strong>.</p>
        <a href="${sampleBaseUrl}/login" style="display:inline-block;background:#800e16;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:11px 20px;border-radius:8px">Verify Email &amp; Sign In</a>
        <p style="font-size:12px;color:#6f605b;margin:20px 0 0">Support: hello@dinegrowth.in</p>
      </div>`,
    },
    {
      id: 'team_invite',
      kind: 'team_invite',
      name: 'Staff Team Invitation',
      category: 'Agency & Team',
      trigger: 'Owner invites Manager, Host, Waiter, or Kitchen staff',
      recipient: 'Invited staff email',
      sourceFile: 'lib/email/templates.ts → teamInviteEmail()',
      subject: teamInvite.subject,
      html: teamInvite.html,
    },
    {
      id: 'booking_confirmation',
      kind: 'booking_confirmation',
      name: 'Guest Booking Confirmed',
      category: 'Bookings & Guests',
      trigger: 'Guest completes a direct table reservation',
      recipient: 'Diner (guest email)',
      sourceFile: 'lib/email/templates.ts → bookingConfirmationEmail()',
      subject: bookingConfirm.subject,
      html: bookingConfirm.html,
    },
    {
      id: 'booking_notification',
      kind: 'booking_notification',
      name: 'Host New Booking Alert',
      category: 'Bookings & Guests',
      trigger: 'New online booking lands on an outlet',
      recipient: 'Restaurant notification email',
      sourceFile: 'lib/email/templates.ts → bookingNotificationEmail()',
      subject: bookingNotify.subject,
      html: bookingNotify.html,
    },
    {
      id: 'enquiry_notification',
      kind: 'enquiry_notification',
      name: 'Private Dining Enquiry',
      category: 'Bookings & Guests',
      trigger: 'Guest submits catering / event enquiry form',
      recipient: 'Restaurant notification email',
      sourceFile: 'lib/email/templates.ts → enquiryNotificationEmail()',
      subject: enquiryNotify.subject,
      html: enquiryNotify.html,
    },
    {
      id: 'feedback_alert',
      kind: 'feedback_alert',
      name: 'Low-Rating Feedback Alert',
      category: 'Bookings & Guests',
      trigger: 'Guest submits private feedback ≤ 3 stars',
      recipient: 'Restaurant owner / manager',
      sourceFile: 'lib/email/templates.ts → feedbackAlertEmail()',
      subject: feedbackAlert.subject,
      html: feedbackAlert.html,
    },
    {
      id: 'review_checkin',
      kind: 'review_checkin',
      name: 'Post-Visit Review Check-in',
      category: 'Bookings & Guests',
      trigger: 'T+2h hourly cron after dining or manual send',
      recipient: 'Diner (guest email)',
      sourceFile: 'lib/email/templates.ts → reviewCheckinEmail()',
      subject: reviewCheckin.subject,
      html: reviewCheckin.html,
    },
    {
      id: 'weekly_digest',
      kind: 'weekly_digest',
      name: 'Monday Weekly Digest',
      category: 'Reports & Exports',
      trigger: 'Weekly Monday 9:00 AM IST cron (/api/cron/digest)',
      recipient: 'Restaurant owner inbox',
      sourceFile: 'lib/email/templates.ts → weeklyDigestEmail()',
      subject: weeklyDigest.subject,
      html: weeklyDigest.html,
    },
    {
      id: 'bulk_qr_export',
      kind: 'bulk_qr_export',
      name: 'Bulk QR Kit Export',
      category: 'Reports & Exports',
      trigger: 'Owner exports bulk QR codes via email in QR Studio',
      recipient: 'Specified recipient email',
      sourceFile: 'app/api/qr/bulk/route.ts',
      subject: `Your QR print kit for ${sampleRestaurant} (12 tables)`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:24px auto;padding:26px;background:#f8f6f2;border-radius:14px;color:#241514">
        <p style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#6f605b;margin:0 0 8px">DineGrowth QR Studio</p>
        <h2 style="margin:0 0 10px;font-size:22px">Your bulk QR kit is ready</h2>
        <p style="font-size:14px;line-height:1.6;color:#4f413d">Your custom-designed table QR print files for <strong>${sampleRestaurant}</strong> are attached / linked below. Links remain active for 7 days.</p>
        <a href="${sampleBaseUrl}/dashboard/qr" style="display:inline-block;margin-top:12px;background:#800e16;color:#fff;text-decoration:none;font-weight:600;font-size:13px;padding:10px 18px;border-radius:8px">Download QR Kit</a>
      </div>`,
    },
  ]
}
