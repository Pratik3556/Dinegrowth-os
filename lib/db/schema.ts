import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

import type {
  RestaurantBranding,
  RestaurantOrderConfig,
  RestaurantSocialLinks,
} from '@/lib/branding'

export const memberRoleEnum = pgEnum('member_role', ['owner', 'manager', 'host', 'waiter', 'kitchen'])
export const shiftStatusEnum = pgEnum('shift_status', ['active', 'on_break', 'ended'])
export const financeEntryTypeEnum = pgEnum('finance_entry_type', ['expense', 'income'])
export const paymentModeEnum = pgEnum('payment_mode', ['upi', 'cash', 'card', 'bank_transfer', 'other'])
export const agencyAdminRoleEnum = pgEnum('agency_admin_role', ['super_admin', 'member'])
export const accountStatusEnum = pgEnum('account_status', ['active', 'trial', 'suspended'])
export const orderFlowEnum = pgEnum('order_flow_mode', ['waiter_verified', 'direct_to_kitchen', 'waiter_only'])
export const kitchenStationEnum = pgEnum('kitchen_station', ['kitchen', 'tandoor', 'bar', 'bakery', 'dessert'])
export const tableSessionStatusEnum = pgEnum('table_session_status', ['open', 'bill_requested', 'closed'])
export const orderStatusEnum = pgEnum('order_status', [
  'pending_verification',
  'approved',
  'sent_to_kitchen',
  'preparing',
  'ready',
  'served',
  'completed',
  'cancelled',
])
export const serviceRequestTypeEnum = pgEnum('service_request_type', [
  'call_waiter',
  'water',
  'bill',
  'assistance',
])
export const dietEnum = pgEnum('diet_type', ['veg', 'non_veg', 'egg', 'jain'])
export const bookingStatusEnum = pgEnum('booking_status', [
  'confirmed',
  'seated',
  'completed',
  'no_show',
  'cancelled',
])
export const bookingSourceEnum = pgEnum('booking_source', [
  'website',
  'whatsapp',
  'walk_in',
  'phone',
  'qr',
])
export const enquiryStatusEnum = pgEnum('enquiry_status', ['new', 'contacted', 'closed'])
export const voucherStatusEnum = pgEnum('voucher_status', [
  'active',
  'redeemed',
  'expired',
  'void',
])
export const messageChannelEnum = pgEnum('message_channel', ['whatsapp', 'email'])
export const messageStatusEnum = pgEnum('message_status', ['sent', 'dry_run', 'failed'])
export const feedbackChannelEnum = pgEnum('feedback_channel', ['whatsapp', 'email', 'public'])
export const trackingChannelEnum = pgEnum('tracking_channel', [
  'instagram',
  'google',
  'meta_ads',
  'table_tent',
  'takeaway_flyer',
  'review_stand',
  'whatsapp',
  'other',
])
export const trackingEventEnum = pgEnum('tracking_event_type', [
  'click',
  'booking',
  'enquiry',
  'voucher_redemption',
  'review_click',
])
export const planEnum = pgEnum('subscription_plan', [
  'digital_setup',
  'growth_partnership',
  'automation_setup',
])
export const subscriptionStatusEnum = pgEnum('subscription_status', [
  'trialing',
  'active',
  'past_due',
  'cancelled',
])

export type ServiceWindow = { name: string; start: string; end: string }
export type ModifierOption = { name: string; priceInr: number }
export type ModifierGroup = {
  name: string
  required?: boolean
  multi?: boolean
  options: ModifierOption[]
}
export type SelectedModifier = { group: string; option: string; priceInr: number }
export type SnapshotPayload = {
  branding?: Partial<RestaurantBranding>
  orderConfig?: Partial<RestaurantOrderConfig>
  serviceWindows?: ServiceWindow[]
  categories: Array<{
    name: string
    description?: string | null
    station: 'kitchen' | 'tandoor' | 'bar' | 'bakery' | 'dessert'
    sortOrder: number
    availableDays?: number[]
    availableStart?: string | null
    availableEnd?: string | null
    items: Array<{
      name: string
      description?: string | null
      priceInr: number
      diet: 'veg' | 'non_veg' | 'egg' | 'jain'
      isJain: boolean
      spiceLevel: number
      isSignature: boolean
      modifierGroups?: ModifierGroup[]
    }>
  }>
}

/* ------------------------------------------------------------------ */
/* Identity                                                            */
/* ------------------------------------------------------------------ */

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    name: text('name'),
    phone: text('phone'),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('users_email_key').on(t.email)],
)

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('sessions_token_hash_key').on(t.tokenHash),
    index('sessions_user_id_idx').on(t.userId),
  ],
)

export const verificationTokens = pgTable(
  'verification_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    codeHash: text('code_hash').notNull(),
    linkTokenHash: text('link_token_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('verification_tokens_email_created_idx').on(t.email, t.createdAt)],
)

export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text('key').primaryKey(),
    windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
    count: integer('count').notNull().default(0),
  },
)

/* ------------------------------------------------------------------ */
/* Tenancy                                                             */
/* ------------------------------------------------------------------ */

export const restaurants = pgTable(
  'restaurants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    city: text('city').notNull(),
    locality: text('locality'),
    cuisine: text('cuisine').notNull(),
    format: text('format').notNull().default('Full-service restaurant'),
    description: text('description'),
    phone: text('phone').notNull(),
    whatsappNumber: text('whatsapp_number').notNull(),
    notificationEmail: text('notification_email').notNull(),
    googleReviewUrl: text('google_review_url'),
    googleMapsUrl: text('google_maps_url'),
    logoUrl: text('logo_url'),
    coverImageUrl: text('cover_image_url'),
    operatingHours: text('operating_hours'),
    gstin: text('gstin'),
    isAcceptingBookings: boolean('is_accepting_bookings').notNull().default(true),
    profileCompletedAt: timestamp('profile_completed_at', { withTimezone: true }),
    branding: jsonb('branding').$type<Partial<RestaurantBranding>>().notNull().default({}),
    socialLinks: jsonb('social_links').$type<RestaurantSocialLinks>().notNull().default({}),
    orderConfig: jsonb('order_config').$type<Partial<RestaurantOrderConfig>>().notNull().default({}),
    ordersVersion: integer('orders_version').notNull().default(1),
    accountStatus: accountStatusEnum('account_status').notNull().default('active'),
    agencyNotes: text('agency_notes'),
    onboardingToken: text('onboarding_token'),
    renewalRemindedAt: timestamp('renewal_reminded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('restaurants_slug_key').on(t.slug)],
)

export const restaurantMembers = pgTable(
  'restaurant_members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: memberRoleEnum('role').notNull().default('owner'),
    pinHash: text('pin_hash'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('restaurant_members_restaurant_user_key').on(t.restaurantId, t.userId),
    index('restaurant_members_user_idx').on(t.userId),
  ],
)

export const teamInvites = pgTable(
  'team_invites',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: memberRoleEnum('role').notNull().default('host'),
    tokenHash: text('token_hash').notNull(),
    invitedByUserId: uuid('invited_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('team_invites_restaurant_idx').on(t.restaurantId),
    uniqueIndex('team_invites_token_hash_key').on(t.tokenHash),
  ],
)

/* ------------------------------------------------------------------ */
/* Menu                                                                */
/* ------------------------------------------------------------------ */

export const menuCategories = pgTable(
  'menu_categories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    sortOrder: integer('sort_order').notNull().default(0),
    station: kitchenStationEnum('station').notNull().default('kitchen'),
    isActive: boolean('is_active').notNull().default(true),
    availableDays: jsonb('available_days').$type<number[]>().notNull().default([]),
    availableStart: text('available_start'),
    availableEnd: text('available_end'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('menu_categories_restaurant_idx').on(t.restaurantId, t.sortOrder)],
)

export const menuItems = pgTable(
  'menu_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => menuCategories.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    priceInr: integer('price_inr').notNull(),
    diet: dietEnum('diet').notNull().default('veg'),
    isJain: boolean('is_jain').notNull().default(false),
    spiceLevel: smallint('spice_level').notNull().default(0),
    allergens: jsonb('allergens').$type<string[]>().notNull().default([]),
    isAvailable: boolean('is_available').notNull().default(true),
    isSignature: boolean('is_signature').notNull().default(false),
    imageUrl: text('image_url'),
    modifierGroups: jsonb('modifier_groups').$type<ModifierGroup[]>().notNull().default([]),
    dailyStock: integer('daily_stock'),
    stockRemaining: integer('stock_remaining'),
    stockResetDate: date('stock_reset_date'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('menu_items_restaurant_idx').on(t.restaurantId, t.sortOrder),
    index('menu_items_category_idx').on(t.categoryId, t.sortOrder),
  ],
)

/* ------------------------------------------------------------------ */
/* Bookings & enquiries                                                */
/* ------------------------------------------------------------------ */

export const bookingSettings = pgTable('booking_settings', {
  restaurantId: uuid('restaurant_id')
    .primaryKey()
    .references(() => restaurants.id, { onDelete: 'cascade' }),
  slotIntervalMinutes: integer('slot_interval_minutes').notNull().default(30),
  maxCoversPerSlot: integer('max_covers_per_slot').notNull().default(24),
  maxPartySize: integer('max_party_size').notNull().default(12),
  minPartySize: integer('min_party_size').notNull().default(1),
  serviceWindows: jsonb('service_windows')
    .$type<ServiceWindow[]>()
    .notNull()
    .default([
      { name: 'Lunch', start: '12:00', end: '15:00' },
      { name: 'Dinner', start: '19:00', end: '23:00' },
    ]),
  blackoutDates: jsonb('blackout_dates').$type<string[]>().notNull().default([]),
  advanceDays: integer('advance_days').notNull().default(30),
  autoConfirm: boolean('auto_confirm').notNull().default(true),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const guests = pgTable(
  'guests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    phone: text('phone').notNull(),
    name: text('name'),
    email: text('email'),
    birthday: date('birthday'),
    anniversary: date('anniversary'),
    visitCount: integer('visit_count').notNull().default(0),
    lastVisitAt: timestamp('last_visit_at', { withTimezone: true }),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    marketingOptIn: boolean('marketing_opt_in').notNull().default(false),
    notes: text('notes'),
    source: text('source'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('guests_restaurant_phone_key').on(t.restaurantId, t.phone),
    index('guests_restaurant_created_idx').on(t.restaurantId, t.createdAt),
  ],
)

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    guestId: uuid('guest_id').references(() => guests.id, { onDelete: 'set null' }),
    code: text('code').notNull(),
    guestName: text('guest_name').notNull(),
    guestPhone: text('guest_phone').notNull(),
    guestEmail: text('guest_email'),
    partySize: integer('party_size').notNull(),
    bookingDate: date('booking_date').notNull(),
    bookingTime: text('booking_time').notNull(),
    status: bookingStatusEnum('status').notNull().default('confirmed'),
    occasion: text('occasion'),
    notes: text('notes'),
    source: bookingSourceEnum('source').notNull().default('website'),
    trackingLinkId: uuid('tracking_link_id'),
    marketingOptIn: boolean('marketing_opt_in').notNull().default(false),
    remindedAt: timestamp('reminded_at', { withTimezone: true }),
    followUpSentAt: timestamp('follow_up_sent_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('bookings_code_key').on(t.code),
    index('bookings_restaurant_date_idx').on(t.restaurantId, t.bookingDate),
    index('bookings_restaurant_status_idx').on(t.restaurantId, t.status),
    index('bookings_restaurant_phone_idx').on(t.restaurantId, t.guestPhone),
    index('bookings_guest_idx').on(t.guestId),
  ],
)

export const enquiries = pgTable(
  'enquiries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    email: text('email'),
    kind: text('kind').notNull().default('Private dining'),
    preferredDate: date('preferred_date'),
    partySize: integer('party_size'),
    message: text('message').notNull(),
    status: enquiryStatusEnum('status').notNull().default('new'),
    source: text('source'),
    trackingLinkId: uuid('tracking_link_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('enquiries_restaurant_status_idx').on(t.restaurantId, t.status),
    index('enquiries_restaurant_created_idx').on(t.restaurantId, t.createdAt),
  ],
)

/* ------------------------------------------------------------------ */
/* Vouchers & feedback                                                 */
/* ------------------------------------------------------------------ */

export const vouchers = pgTable(
  'vouchers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    guestId: uuid('guest_id').references(() => guests.id, { onDelete: 'set null' }),
    issuedToPhone: text('issued_to_phone'),
    status: voucherStatusEnum('status').notNull().default('active'),
    redeemedAt: timestamp('redeemed_at', { withTimezone: true }),
    redeemedByUserId: uuid('redeemed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('vouchers_code_key').on(t.code),
    index('vouchers_restaurant_status_idx').on(t.restaurantId, t.status),
  ],
)

export const feedbackResponses = pgTable(
  'feedback_responses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    guestId: uuid('guest_id').references(() => guests.id, { onDelete: 'set null' }),
    bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    channel: feedbackChannelEnum('channel').notNull().default('whatsapp'),
    rating: smallint('rating').notNull(),
    comment: text('comment'),
    alertedManager: boolean('alerted_manager').notNull().default(false),
    googleClickAt: timestamp('google_click_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('feedback_restaurant_created_idx').on(t.restaurantId, t.createdAt)],
)

/* ------------------------------------------------------------------ */
/* Automation                                                          */
/* ------------------------------------------------------------------ */

export const whatsappRules = pgTable(
  'whatsapp_rules',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    keyword: text('keyword').notNull(),
    response: text('response').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    hitCount: integer('hit_count').notNull().default(0),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('whatsapp_rules_restaurant_idx').on(t.restaurantId, t.sortOrder)],
)

export const messageLogs = pgTable(
  'message_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id').references(() => restaurants.id, {
      onDelete: 'cascade',
    }),
    channel: messageChannelEnum('channel').notNull(),
    kind: text('kind').notNull(),
    toAddress: text('to_address').notNull(),
    guestId: uuid('guest_id').references(() => guests.id, { onDelete: 'set null' }),
    bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    status: messageStatusEnum('status').notNull().default('sent'),
    provider: text('provider'),
    providerMessageId: text('provider_message_id'),
    subject: text('subject'),
    bodyPreview: text('body_preview'),
    error: text('error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('message_logs_restaurant_created_idx').on(t.restaurantId, t.createdAt),
    index('message_logs_kind_idx').on(t.kind),
  ],
)

/* ------------------------------------------------------------------ */
/* Attribution                                                         */
/* ------------------------------------------------------------------ */

export const trackingLinks = pgTable(
  'tracking_links',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    label: text('label').notNull(),
    channel: trackingChannelEnum('channel').notNull().default('other'),
    destinationPath: text('destination_path').notNull(),
    clicks: integer('clicks').notNull().default(0),
    conversions: integer('conversions').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('tracking_links_code_key').on(t.code),
    index('tracking_links_restaurant_channel_idx').on(t.restaurantId, t.channel),
  ],
)

export const trackingEvents = pgTable(
  'tracking_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    trackingLinkId: uuid('tracking_link_id').references(() => trackingLinks.id, {
      onDelete: 'set null',
    }),
    type: trackingEventEnum('type').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('tracking_events_restaurant_type_idx').on(t.restaurantId, t.type, t.createdAt),
    index('tracking_events_link_idx').on(t.trackingLinkId),
  ],
)

/* ------------------------------------------------------------------ */
/* Billing                                                             */
/* ------------------------------------------------------------------ */

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    plan: planEnum('plan').notNull().default('digital_setup'),
    status: subscriptionStatusEnum('status').notNull().default('trialing'),
    amountInr: integer('amount_inr').notNull().default(0),
    billingEmail: text('billing_email'),
    billingName: text('billing_name'),
    gstin: text('gstin'),
    razorpaySubscriptionId: text('razorpay_subscription_id'),
    razorpayPaymentId: text('razorpay_payment_id'),
    currentPeriodStart: timestamp('current_period_start', { withTimezone: true }),
    currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('subscriptions_restaurant_key').on(t.restaurantId)],
)

/* ------------------------------------------------------------------ */
/* Tables, Dine-in Ordering, Waiter & Kitchen (KDS)                    */
/* ------------------------------------------------------------------ */

export const restaurantTables = pgTable(
  'restaurant_tables',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    zone: text('zone').notNull().default('Main Dining'),
    seats: integer('seats').notNull().default(4),
    qrCode: text('qr_code').notNull(),
    layoutX: integer('layout_x'),
    layoutY: integer('layout_y'),
    shape: text('shape').notNull().default('square'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('restaurant_tables_qr_code_key').on(t.qrCode),
    uniqueIndex('restaurant_tables_restaurant_label_key').on(t.restaurantId, t.label),
    index('restaurant_tables_restaurant_idx').on(t.restaurantId),
  ],
)

export const tableSessions = pgTable(
  'table_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    tableId: uuid('table_id').references(() => restaurantTables.id, { onDelete: 'set null' }),
    tableLabel: text('table_label').notNull(),
    guestName: text('guest_name'),
    guestPhone: text('guest_phone'),
    status: tableSessionStatusEnum('status').notNull().default('open'),
    paymentMethod: paymentModeEnum('payment_method'),
    discountInr: integer('discount_inr').notNull().default(0),
    discountLabel: text('discount_label'),
    tipInr: integer('tip_inr').notNull().default(0),
    splitCount: integer('split_count').notNull().default(1),
    openedAt: timestamp('opened_at', { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
  },
  (t) => [
    index('table_sessions_restaurant_status_idx').on(t.restaurantId, t.status),
    index('table_sessions_restaurant_table_idx').on(t.restaurantId, t.tableLabel),
  ],
)

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    sessionId: uuid('session_id').references(() => tableSessions.id, { onDelete: 'set null' }),
    tableId: uuid('table_id').references(() => restaurantTables.id, { onDelete: 'set null' }),
    tableLabel: text('table_label').notNull(),
    orderNumber: text('order_number').notNull(),
    guestName: text('guest_name'),
    guestPhone: text('guest_phone'),
    source: text('source').notNull().default('qr'),
    status: orderStatusEnum('status').notNull().default('pending_verification'),
    notes: text('notes'),
    subtotalInr: integer('subtotal_inr').notNull().default(0),
    taxInr: integer('tax_inr').notNull().default(0),
    serviceChargeInr: integer('service_charge_inr').notNull().default(0),
    totalInr: integer('total_inr').notNull().default(0),
    verifiedByUserId: uuid('verified_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    assignedToUserId: uuid('assigned_to_user_id').references(() => users.id, { onDelete: 'set null' }),
    idempotencyKey: text('idempotency_key'),
    revision: integer('revision').notNull().default(1),
    exceptionFlag: boolean('exception_flag').notNull().default(false),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    kitchenStartedAt: timestamp('kitchen_started_at', { withTimezone: true }),
    readyAt: timestamp('ready_at', { withTimezone: true }),
    servedAt: timestamp('served_at', { withTimezone: true }),
    cancelledReason: text('cancelled_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('orders_restaurant_number_key').on(t.restaurantId, t.orderNumber),
    index('orders_restaurant_status_idx').on(t.restaurantId, t.status),
    index('orders_restaurant_created_idx').on(t.restaurantId, t.createdAt),
    index('orders_session_idx').on(t.sessionId),
  ],
)

export const orderItems = pgTable(
  'order_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    menuItemId: uuid('menu_item_id').references(() => menuItems.id, { onDelete: 'set null' }),
    nameSnapshot: text('name_snapshot').notNull(),
    priceInrSnapshot: integer('price_inr_snapshot').notNull(),
    dietSnapshot: dietEnum('diet_snapshot').notNull().default('veg'),
    isJainSnapshot: boolean('is_jain_snapshot').notNull().default(false),
    station: kitchenStationEnum('station').notNull().default('kitchen'),
    quantity: integer('quantity').notNull().default(1),
    isJain: boolean('is_jain').notNull().default(false),
    selectedModifiers: jsonb('selected_modifiers').$type<SelectedModifier[]>().notNull().default([]),
    notes: text('notes'),
    prepared: boolean('prepared').notNull().default(false),
    stockDeducted: boolean('stock_deducted').notNull().default(false),
    stockRestoredQty: integer('stock_restored_qty').notNull().default(0),
    wasteQty: integer('waste_qty').notNull().default(0),
  },
  (t) => [index('order_items_order_idx').on(t.orderId)],
)

export const orderEvents = pgTable(
  'order_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
    sessionId: uuid('session_id').references(() => tableSessions.id, { onDelete: 'set null' }),
    eventType: text('event_type').notNull(),
    fromStatus: text('from_status'),
    toStatus: text('to_status'),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorRole: text('actor_role'),
    actorName: text('actor_name'),
    reason: text('reason'),
    requiresApproval: boolean('requires_approval').notNull().default(false),
    approvedByUserId: uuid('approved_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    amountDeltaInr: integer('amount_delta_inr').notNull().default(0),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('order_events_restaurant_created_idx').on(t.restaurantId, t.createdAt),
    index('order_events_order_created_idx').on(t.orderId, t.createdAt),
    index('order_events_session_created_idx').on(t.sessionId, t.createdAt),
    index('order_events_restaurant_type_idx').on(t.restaurantId, t.eventType, t.createdAt),
  ],
)

export const serviceRequests = pgTable(
  'service_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    tableLabel: text('table_label').notNull(),
    type: serviceRequestTypeEnum('type').notNull().default('call_waiter'),
    note: text('note'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolvedByUserId: uuid('resolved_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('service_requests_restaurant_idx').on(t.restaurantId, t.createdAt)],
)

export const staffShifts = pgTable(
  'staff_shifts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: shiftStatusEnum('status').notNull().default('active'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    breakStartedAt: timestamp('break_started_at', { withTimezone: true }),
    totalBreakMinutes: integer('total_break_minutes').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('staff_shifts_restaurant_status_idx').on(t.restaurantId, t.status),
    index('staff_shifts_restaurant_user_idx').on(t.restaurantId, t.userId, t.startedAt),
  ],
)

export const financeEntries = pgTable(
  'finance_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    type: financeEntryTypeEnum('type').notNull().default('expense'),
    category: text('category').notNull(),
    title: text('title').notNull(),
    amountInr: integer('amount_inr').notNull(),
    paymentMode: paymentModeEnum('payment_mode').notNull().default('upi'),
    entryDate: date('entry_date').notNull(),
    vendor: text('vendor'),
    notes: text('notes'),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('finance_entries_restaurant_date_idx').on(t.restaurantId, t.entryDate),
    index('finance_entries_restaurant_type_idx').on(t.restaurantId, t.type),
  ],
)

/* ------------------------------------------------------------------ */
/* Agency Control Center (agency.dinegrowth.in — fully isolated!)      */
/* ------------------------------------------------------------------ */

export const agencySettings = pgTable('agency_settings', {
  id: text('id').primaryKey().default('default'),
  agencyName: text('agency_name').notNull().default('DineGrowth Agency'),
  supportEmail: text('support_email').notNull().default('hello@dinegrowth.in'),
  primaryColor: text('primary_color').notNull().default('#800e16'),
  logoUrl: text('logo_url'),
  appDomain: text('app_domain').notNull().default('app.dinegrowth.in'),
  agencyDomain: text('agency_domain').notNull().default('agency.dinegrowth.in'),
  defaultPlan: planEnum('default_plan').notNull().default('digital_setup'),
  defaultTrialDays: integer('default_trial_days').notNull().default(14),
  legalName: text('legal_name'),
  gstin: text('gstin'),
  address: text('address'),
  invoicePrefix: text('invoice_prefix').notNull().default('DG-INV'),
  uiTheme: jsonb('ui_theme').$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const agencyAdmins = pgTable(
  'agency_admins',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    name: text('name').notNull(),
    role: agencyAdminRoleEnum('role').notNull().default('super_admin'),
    passwordHash: text('password_hash'),
    pinHash: text('pin_hash'),
    pinUpdatedAt: timestamp('pin_updated_at', { withTimezone: true }),
    isActive: boolean('is_active').notNull().default(true),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('agency_admins_email_key').on(t.email)],
)

export const agencySessions = pgTable(
  'agency_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    adminId: uuid('admin_id')
      .notNull()
      .references(() => agencyAdmins.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('agency_sessions_token_hash_key').on(t.tokenHash),
    index('agency_sessions_admin_idx').on(t.adminId),
  ],
)

export const agencyOtpChallenges = pgTable(
  'agency_otp_challenges',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    adminId: uuid('admin_id')
      .notNull()
      .references(() => agencyAdmins.id, { onDelete: 'cascade' }),
    codeHash: text('code_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('agency_otp_admin_idx').on(t.adminId, t.createdAt)],
)

export const agencyBroadcasts = pgTable(
  'agency_broadcasts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    tone: text('tone').notNull().default('info'),
    target: text('target').notNull().default('all'),
    isActive: boolean('is_active').notNull().default(true),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('agency_broadcasts_active_idx').on(t.isActive, t.createdAt)],
)

export const agencySnapshots = pgTable('agency_snapshots', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  description: text('description'),
  category: text('category').notNull().default('General'),
  sourceRestaurantId: uuid('source_restaurant_id').references(() => restaurants.id, {
    onDelete: 'set null',
  }),
  payload: jsonb('payload').$type<SnapshotPayload>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const agencyInvoices = pgTable(
  'agency_invoices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    invoiceNumber: text('invoice_number').notNull(),
    restaurantId: uuid('restaurant_id')
      .notNull()
      .references(() => restaurants.id, { onDelete: 'cascade' }),
    amountInr: integer('amount_inr').notNull(),
    gstPercent: integer('gst_percent').notNull().default(18),
    gstInr: integer('gst_inr').notNull().default(0),
    totalInr: integer('total_inr').notNull(),
    sacCode: text('sac_code').notNull().default('998314'),
    periodLabel: text('period_label').notNull(),
    status: text('status').notNull().default('unpaid'),
    notes: text('notes'),
    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp('paid_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('agency_invoices_number_key').on(t.invoiceNumber),
    index('agency_invoices_restaurant_idx').on(t.restaurantId),
  ],
)

export type User = typeof users.$inferSelect
export type Restaurant = typeof restaurants.$inferSelect
export type MenuCategory = typeof menuCategories.$inferSelect
export type MenuItem = typeof menuItems.$inferSelect
export type Booking = typeof bookings.$inferSelect
export type Enquiry = typeof enquiries.$inferSelect
export type Guest = typeof guests.$inferSelect
export type Voucher = typeof vouchers.$inferSelect
export type TrackingLink = typeof trackingLinks.$inferSelect
export type BookingSettingsRow = typeof bookingSettings.$inferSelect
export type RestaurantTable = typeof restaurantTables.$inferSelect
export type TableSession = typeof tableSessions.$inferSelect
export type Order = typeof orders.$inferSelect
export type OrderItem = typeof orderItems.$inferSelect
export type OrderEvent = typeof orderEvents.$inferSelect
export type ServiceRequest = typeof serviceRequests.$inferSelect
export type StaffShift = typeof staffShifts.$inferSelect
export type FinanceEntry = typeof financeEntries.$inferSelect
export type AgencySettings = typeof agencySettings.$inferSelect
export type AgencyAdmin = typeof agencyAdmins.$inferSelect
export type AccountStatus = (typeof accountStatusEnum.enumValues)[number]
export type AgencyAdminRole = (typeof agencyAdminRoleEnum.enumValues)[number]
export type MemberRole = (typeof memberRoleEnum.enumValues)[number]
export type ShiftStatus = (typeof shiftStatusEnum.enumValues)[number]
export type FinanceEntryType = (typeof financeEntryTypeEnum.enumValues)[number]
export type PaymentMode = (typeof paymentModeEnum.enumValues)[number]
export type OrderStatus = (typeof orderStatusEnum.enumValues)[number]
export type KitchenStation = (typeof kitchenStationEnum.enumValues)[number]
