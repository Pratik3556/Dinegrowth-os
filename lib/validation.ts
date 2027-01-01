import { z } from 'zod'
import { normalizeIndianPhone } from '@/lib/phone'
import { isValidDateString } from '@/lib/format'

const trimmed = (min: number, max: number) => z.string().trim().min(min).max(max)
const timeString = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM')
const isoDate = z.string().refine(isValidDateString, 'Use YYYY-MM-DD')
const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === '' || /^https?:\/\/[^\s]+$/i.test(v), 'Enter a full https:// link')
  .optional()
  .transform((v) => (v ? v : undefined))

export const emailSchema = z.string().trim().toLowerCase().email().max(254)

export const otpRequestSchema = z.object({
  email: emailSchema,
  mode: z.enum(['login', 'signup']).optional().default('login'),
})

export const otpVerifySchema = z.object({
  email: emailSchema,
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code'),
})

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(48)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens')

export const RESTAURANT_FORMATS = [
  'Full-service restaurant',
  'Café & bakery',
  'Cloud kitchen',
  'Hospitality group',
] as const

const mediaOrHttpsUrl = z
  .string()
  .trim()
  .max(500)
  .refine(
    (v) => v === '' || /^\/api\/media\//.test(v) || /^\/images\//.test(v) || /^\/logo\.webp$/.test(v) || /^https?:\/\/[^\s]+$/i.test(v),
    'Upload a valid image or enter an https:// link',
  )

export const brandingSchema = z.object({
  themeId: z.enum([
    'heritage_crimson',
    'editorial_charcoal',
    'coastal_linen',
    'botanical_sage',
    'saffron_brass',
    'minimal_mono',
  ]),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a valid hex color'),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a valid hex color'),
  fontPreset: z.enum(['editorial_serif', 'modern_sans', 'classic_bistro']),
  radiusPreset: z.enum(['sharp', 'soft', 'rounded']),
  heroLayout: z.enum(['split', 'full_bleed', 'compact']),
  announcementText: z.string().trim().max(180).default(''),
  showPriceTags: z.boolean().default(true),
  showAllergens: z.boolean().default(true),
  showSpiceLevel: z.boolean().default(true),
  showSearch: z.boolean().default(true),
  showSocials: z.boolean().default(true),
})

export const socialLinksSchema = z.object({
  instagram: optionalUrl,
  facebook: optionalUrl,
  twitter: optionalUrl,
  youtube: optionalUrl,
  website: optionalUrl,
  zomato: optionalUrl,
  swiggy: optionalUrl,
  tripadvisor: optionalUrl,
})

export const orderConfigSchema = z.object({
  enableTableBookings: z.boolean().default(true),
  enableDineInOrdering: z.boolean().default(true),
  enableWaiterPortal: z.boolean().default(true),
  enableKitchenPortal: z.boolean().default(true),
  enableVouchers: z.boolean().default(true),
  enablePrivateDining: z.boolean().default(true),
  orderFlow: z.enum(['waiter_verified', 'direct_to_kitchen', 'waiter_only']).default('waiter_verified'),
  requireTableNumber: z.boolean().default(true),
  requireGuestPhone: z.boolean().default(false),
  allowAddOnRounds: z.boolean().default(true),
  gstPercent: z.coerce.number().min(0).max(28).default(5),
  serviceChargePercent: z.coerce.number().min(0).max(20).default(0),
  soundAlerts: z.boolean().default(true),
})

export const onboardingSchema = z.object({
  name: trimmed(2, 80),
  slug: slugSchema,
  city: trimmed(2, 60),
  locality: trimmed(0, 80).optional(),
  cuisine: trimmed(2, 80),
  format: z.enum(RESTAURANT_FORMATS),
  phone: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const normalized = normalizeIndianPhone(v)
      if (!normalized) {
        ctx.addIssue({ code: 'custom', message: 'Enter a valid 10-digit Indian mobile number' })
        return z.NEVER
      }
      return normalized
    }),
  whatsappNumber: z
    .string()
    .trim()
    .optional()
    .transform((v, ctx) => {
      if (!v) return undefined
      const normalized = normalizeIndianPhone(v)
      if (!normalized) {
        ctx.addIssue({ code: 'custom', message: 'Enter a valid WhatsApp number' })
        return z.NEVER
      }
      return normalized
    }),
  logoUrl: mediaOrHttpsUrl.refine((v) => v.length > 0, 'Please upload your restaurant logo'),
  coverImageUrl: mediaOrHttpsUrl.refine((v) => v.length > 0, 'Please upload your restaurant cover photo'),
  googleReviewUrl: optionalUrl,
  googleMapsUrl: optionalUrl,
  operatingHours: trimmed(2, 120),
  description: trimmed(0, 400).optional(),
  themeId: z
    .enum([
      'heritage_crimson',
      'editorial_charcoal',
      'coastal_linen',
      'botanical_sage',
      'saffron_brass',
      'minimal_mono',
    ])
    .optional(),
  enableDineInOrdering: z.boolean().optional(),
  enableWaiterPortal: z.boolean().optional(),
  enableKitchenPortal: z.boolean().optional(),
  enableTableBookings: z.boolean().optional(),
  orderFlow: z.enum(['waiter_verified', 'direct_to_kitchen', 'waiter_only']).optional(),
  seedSampleMenu: z.boolean().optional(),
})

export const menuCategorySchema = z.object({
  name: trimmed(2, 60),
  description: z.string().trim().max(160).optional(),
})

export const DIET_VALUES = ['veg', 'non_veg', 'egg', 'jain'] as const

export const menuItemSchema = z.object({
  categoryId: z.string().uuid(),
  name: trimmed(2, 80),
  description: z.string().trim().max(300).optional(),
  priceInr: z.coerce.number().int().min(0).max(200_000),
  diet: z.enum(DIET_VALUES),
  isJain: z.boolean().optional().default(false),
  spiceLevel: z.coerce.number().int().min(0).max(3).optional().default(0),
  isSignature: z.boolean().optional().default(false),
  allergens: z.array(trimmed(2, 30)).max(8).optional().default([]),
})

export const bookingSettingsSchema = z.object({
  slotIntervalMinutes: z.coerce.number().int().min(15).max(120),
  maxCoversPerSlot: z.coerce.number().int().min(1).max(500),
  maxPartySize: z.coerce.number().int().min(1).max(60),
  minPartySize: z.coerce.number().int().min(1).max(20),
  advanceDays: z.coerce.number().int().min(1).max(180),
  autoConfirm: z.boolean().optional().default(true),
  serviceWindows: z
    .array(
      z.object({
        name: trimmed(1, 24),
        start: timeString,
        end: timeString,
      }),
    )
    .min(1)
    .max(4),
  blackoutDates: z.array(isoDate).max(60).optional().default([]),
})

export const bookingStatusValues = [
  'confirmed',
  'seated',
  'completed',
  'no_show',
  'cancelled',
] as const

export const publicBookingSchema = z.object({
  guestName: trimmed(2, 80),
  phone: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const normalized = normalizeIndianPhone(v)
      if (!normalized) {
        ctx.addIssue({ code: 'custom', message: 'Enter a valid 10-digit Indian mobile number' })
        return z.NEVER
      }
      return normalized
    }),
  email: z
    .union([emailSchema, z.literal('')])
    .optional()
    .transform((v) => (v ? v : undefined)),
  partySize: z.coerce.number().int().min(1).max(60),
  date: isoDate,
  time: timeString,
  occasion: z.string().trim().max(60).optional(),
  notes: z.string().trim().max(500).optional(),
  marketingOptIn: z.boolean().optional().default(false),
  source: z.enum(['website', 'whatsapp', 'walk_in', 'phone', 'qr']).optional(),
  linkCode: z.string().trim().max(16).optional(),
})

export const enquirySchema = z.object({
  name: trimmed(2, 80),
  phone: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const normalized = normalizeIndianPhone(v)
      if (!normalized) {
        ctx.addIssue({ code: 'custom', message: 'Enter a valid 10-digit Indian mobile number' })
        return z.NEVER
      }
      return normalized
    }),
  email: z
    .union([emailSchema, z.literal('')])
    .optional()
    .transform((v) => (v ? v : undefined)),
  kind: z.enum(['Private dining', 'Catering', 'Large party', 'Corporate event', 'Other']),
  preferredDate: z.union([isoDate, z.literal('')]).optional(),
  partySize: z.coerce.number().int().min(1).max(2000).optional(),
  message: trimmed(5, 1000),
})

export const guestSchema = z.object({
  name: trimmed(2, 80),
  phone: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const normalized = normalizeIndianPhone(v)
      if (!normalized) {
        ctx.addIssue({ code: 'custom', message: 'Enter a valid 10-digit Indian mobile number' })
        return z.NEVER
      }
      return normalized
    }),
  email: z
    .union([emailSchema, z.literal('')])
    .optional()
    .transform((v) => (v ? v : undefined)),
  birthday: z.union([isoDate, z.literal('')]).optional(),
  anniversary: z.union([isoDate, z.literal('')]).optional(),
  tags: z.array(trimmed(1, 24)).max(8).optional().default([]),
  marketingOptIn: z.boolean().optional().default(false),
  notes: z.string().trim().max(500).optional(),
})

export const voucherSchema = z.object({
  title: trimmed(3, 80),
  description: z.string().trim().max(240).optional(),
  expiresAt: z.union([isoDate, z.literal('')]).optional(),
  guestId: z.union([z.string().uuid(), z.literal('')]).optional(),
  issuedToPhone: z
    .string()
    .trim()
    .optional()
    .transform((v, ctx) => {
      if (!v) return undefined
      const normalized = normalizeIndianPhone(v)
      if (!normalized) {
        ctx.addIssue({ code: 'custom', message: 'Enter a valid 10-digit Indian mobile number' })
        return z.NEVER
      }
      return normalized
    }),
})

export const whatsappRuleSchema = z.object({
  keyword: trimmed(1, 40),
  response: trimmed(5, 900),
})

export const TRACKING_CHANNEL_VALUES = [
  'instagram',
  'google',
  'meta_ads',
  'table_tent',
  'takeaway_flyer',
  'review_stand',
  'whatsapp',
  'other',
] as const

export const trackingLinkSchema = z.object({
  label: trimmed(2, 60),
  channel: z.enum(TRACKING_CHANNEL_VALUES),
})

export const inviteSchema = z.object({
  email: emailSchema,
  role: z.enum(['owner', 'manager', 'host', 'waiter', 'kitchen']),
})

export const restaurantSettingsSchema = z.object({
  name: trimmed(2, 80),
  city: trimmed(2, 60),
  locality: z.string().trim().max(80).optional(),
  cuisine: trimmed(2, 80),
  format: z.enum(RESTAURANT_FORMATS),
  description: z.string().trim().max(400).optional(),
  phone: z.string().trim(),
  whatsappNumber: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const normalized = normalizeIndianPhone(v)
      if (!normalized) {
        ctx.addIssue({ code: 'custom', message: 'Enter a valid WhatsApp number' })
        return z.NEVER
      }
      return normalized
    }),
  notificationEmail: emailSchema,
  googleReviewUrl: optionalUrl,
  googleMapsUrl: optionalUrl,
  logoUrl: optionalUrl,
  coverImageUrl: optionalUrl,
  operatingHours: z.string().trim().max(120).optional(),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .optional()
    .refine((v) => !v || /^[0-9A-Z]{15}$/.test(v), 'GSTIN must be 15 characters'),
  isAcceptingBookings: z.boolean().optional().default(true),
})

export const planValues = ['digital_setup', 'growth_partnership', 'automation_setup'] as const

export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Please check the form and try again.'
}
