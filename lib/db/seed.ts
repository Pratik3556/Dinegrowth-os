import '../load-env'
import { eq } from 'drizzle-orm'
import { db, pool } from './index'
import {
  bookingSettings,
  bookings,
  enquiries,
  feedbackResponses,
  guests,
  menuCategories,
  menuItems,
  messageLogs,
  restaurantMembers,
  restaurants,
  subscriptions,
  trackingEvents,
  trackingLinks,
  users,
  vouchers,
  whatsappRules,
} from './schema'
import { addDaysToDateString, istDateString } from '../format'

const OWNER_EMAIL = 'example@dinegrowth.in'
const SLUG = 'dinegrowth-example'

async function seed() {
  for (const oldSlug of ['saffron-courtyard', SLUG]) {
    const existing = await db.select().from(restaurants).where(eq(restaurants.slug, oldSlug)).limit(1)
    if (existing.length > 0) {
      await db.delete(restaurants).where(eq(restaurants.id, existing[0]!.id))
      console.log(`Cleared previous ${oldSlug} record`)
    }
  }
  for (const oldEmail of ['owner@saffroncourtyard.in', OWNER_EMAIL]) {
    const existingUser = await db.select().from(users).where(eq(users.email, oldEmail)).limit(1)
    if (existingUser.length > 0) {
      await db.delete(users).where(eq(users.id, existingUser[0]!.id))
    }
  }

  const today = istDateString()
  const tomorrow = addDaysToDateString(today, 1)

  const [owner] = await db
    .insert(users)
    .values({ email: OWNER_EMAIL, name: 'Aarav Mehta', phone: '+919845012345' })
    .returning()

  const [restaurant] = await db
    .insert(restaurants)
    .values({
      slug: SLUG,
      name: 'DineGrowth Example',
      city: 'Bengaluru',
      locality: 'Indiranagar',
      cuisine: 'Modern Indian · Café · Wood-Fired',
      format: 'Full-service restaurant',
      description:
        'An example DineGrowth storefront showing live menus, QR table ordering, direct bookings and brand themes.',
      phone: '+919845000000',
      whatsappNumber: '+919845000000',
      notificationEmail: OWNER_EMAIL,
      googleReviewUrl: null,
      googleMapsUrl: 'https://maps.google.com/?q=Indiranagar+Bengaluru',
      logoUrl: '/logo.webp',
      coverImageUrl: '/images/example-cover.jpg',
      operatingHours: '12:00–15:00, 19:00–23:00',
      profileCompletedAt: new Date(),
      gstin: null,
    })
    .returning()

  await db.insert(restaurantMembers).values({
    restaurantId: restaurant!.id,
    userId: owner!.id,
    role: 'owner',
  })

  await db.insert(bookingSettings).values({
    restaurantId: restaurant!.id,
    slotIntervalMinutes: 30,
    maxCoversPerSlot: 28,
    maxPartySize: 12,
    minPartySize: 1,
    serviceWindows: [
      { name: 'Lunch', start: '12:00', end: '15:00' },
      { name: 'Dinner', start: '19:00', end: '23:00' },
    ],
    blackoutDates: [addDaysToDateString(today, 12)],
    advanceDays: 30,
    autoConfirm: true,
  })

  await db.insert(subscriptions).values({
    restaurantId: restaurant!.id,
    plan: 'growth_partnership',
    status: 'active',
    amountInr: 3499,
    billingEmail: OWNER_EMAIL,
    billingName: 'DineGrowth Example',
    gstin: '29AABCS1429A1Z5',
    currentPeriodStart: new Date(Date.now() - 12 * 86_400_000),
    currentPeriodEnd: new Date(Date.now() + 18 * 86_400_000),
  })

  /* ---------------------------- Menu ---------------------------- */

  const categorySeed = [
    { name: 'Starters', description: 'Small plates to open the table' },
    { name: 'Mains', description: 'Slow-cooked signatures from the tandoor and kadhai' },
    { name: 'Breads & Rice', description: 'Wood-fired breads and long-grain biryanis' },
    { name: 'Beverages', description: 'Coolers, chai and house sorbets' },
    { name: 'Desserts', description: 'To finish on a sweet note' },
  ]
  const categories = await db
    .insert(menuCategories)
    .values(categorySeed.map((c, i) => ({ ...c, restaurantId: restaurant!.id, sortOrder: i })))
    .returning()
  const cat = (name: string) => categories.find((c) => c.name === name)!.id

  const itemSeed: Array<{
    category: string
    name: string
    description: string
    priceInr: number
    diet: 'veg' | 'non_veg' | 'egg' | 'jain'
    isJain?: boolean
    spiceLevel?: number
    allergens?: string[]
    isSignature?: boolean
    isAvailable?: boolean
  }> = [
    { category: 'Starters', name: 'Dahi Ke Kebab', description: 'Hung curd, green chilli and mint, pan-seared till golden.', priceInr: 340, diet: 'veg', isJain: true, spiceLevel: 1, allergens: ['Dairy'], isSignature: true },
    { category: 'Starters', name: 'Tandoori Mushroom Galouti', description: 'Button mushroom and cashew galouti on mini ulte tawa paratha.', priceInr: 420, diet: 'veg', isJain: true, spiceLevel: 1, allergens: ['Nuts', 'Dairy', 'Gluten'] },
    { category: 'Starters', name: 'Burnt Chilli Chicken', description: 'Kolkata-style chilli chicken tossed with burnt garlic and spring onion.', priceInr: 460, diet: 'non_veg', spiceLevel: 3, allergens: ['Soy'] },
    { category: 'Starters', name: 'Kane Rava Fry', description: 'Mangalorean ladyfish, semolina crust, curry leaf butter.', priceInr: 560, diet: 'non_veg', spiceLevel: 2, allergens: ['Fish', 'Gluten'], isSignature: true },
    { category: 'Starters', name: 'Egg Kejriwal', description: 'Baked eggs on masala toast with green chutney and cheese.', priceInr: 320, diet: 'egg', spiceLevel: 1, allergens: ['Egg', 'Gluten', 'Dairy'] },
    { category: 'Mains', name: 'Dal Makhani', description: 'Black dal simmered 24 hours with a slow cream finish.', priceInr: 420, diet: 'veg', isJain: true, spiceLevel: 1, allergens: ['Dairy'], isSignature: true },
    { category: 'Mains', name: 'Subz Miloni', description: 'Seasonal vegetables in a spinach and cashew gravy.', priceInr: 440, diet: 'veg', isJain: true, spiceLevel: 1, allergens: ['Nuts', 'Dairy'] },
    { category: 'Mains', name: 'Paneer Lababdar', description: 'Hand-pressed paneer in a smoked tomato and fenugreek gravy.', priceInr: 480, diet: 'veg', spiceLevel: 2, allergens: ['Dairy'] },
    { category: 'Mains', name: 'Butter Chicken 1961', description: 'Tandoori chicken in a slow-reduced tomato butter gravy.', priceInr: 560, diet: 'non_veg', spiceLevel: 1, allergens: ['Dairy', 'Nuts'], isSignature: true },
    { category: 'Mains', name: 'Laal Maas', description: 'Rajasthani mutton curry with Mathania chillies and garlic.', priceInr: 680, diet: 'non_veg', spiceLevel: 3, isSignature: true },
    { category: 'Mains', name: 'Alleppey Fish Curry', description: 'Seer fish in raw mango and coconut curry, served with kappa.', priceInr: 640, diet: 'non_veg', spiceLevel: 2, allergens: ['Fish'] },
    { category: 'Mains', name: 'Margherita Kulcha Pizza', description: 'Fusion comfort — kulcha base, san marzano, basil. (Seasonal, 86 right now)', priceInr: 380, diet: 'veg', isAvailable: false },
    { category: 'Breads & Rice', name: 'Truffle Cheese Naan', description: 'Wood-fired naan brushed with truffle butter and mozzarella.', priceInr: 240, diet: 'veg', allergens: ['Gluten', 'Dairy'] },
    { category: 'Breads & Rice', name: 'Laccha Paratha', description: 'Whole-wheat, 18 flaky layers, ghee finish.', priceInr: 110, diet: 'veg', isJain: true, allergens: ['Gluten', 'Dairy'] },
    { category: 'Breads & Rice', name: 'Hyderabadi Mutton Biryani', description: 'Dum-cooked basmati, mutton shanks, mirchi ka salan and burani raita.', priceInr: 640, diet: 'non_veg', spiceLevel: 2, allergens: ['Dairy'], isSignature: true },
    { category: 'Breads & Rice', name: 'Subz Dum Biryani', description: 'Garden vegetables and aromatics layered with long-grain basmati.', priceInr: 460, diet: 'veg', isJain: true, spiceLevel: 1, allergens: ['Dairy'] },
    { category: 'Beverages', name: 'Kokum Cooler', description: 'Konkan kokum, roasted cumin, black salt, soda.', priceInr: 190, diet: 'veg', isJain: true },
    { category: 'Beverages', name: 'Masala Chai', description: 'Assam leaf brewed with ginger and green cardamom.', priceInr: 90, diet: 'veg', isJain: true, allergens: ['Dairy'] },
    { category: 'Beverages', name: 'Nimbu Pudina Soda', description: 'Lime, mint, sendha namak, chilled soda.', priceInr: 160, diet: 'veg', isJain: true },
    { category: 'Desserts', name: 'Rasmalai Tres Leches', description: 'House signature dessert — cardamom sponge, spiced milk, pistachio.', priceInr: 260, diet: 'veg', isJain: true, allergens: ['Dairy', 'Nuts', 'Gluten'], isSignature: true },
    { category: 'Desserts', name: 'Gulab Jamun Cheesecake', description: 'Baked cheesecake with rose syrup and warm gulab jamun.', priceInr: 280, diet: 'veg', isJain: true, allergens: ['Dairy', 'Gluten'] },
    { category: 'Desserts', name: 'Paandan Kulfi', description: 'Slow-churned kulfi with betel leaf, gulkand and fennel.', priceInr: 220, diet: 'veg', isJain: true, allergens: ['Dairy', 'Nuts'] },
  ]

  await db.insert(menuItems).values(
    itemSeed.map((item, index) => ({
      restaurantId: restaurant!.id,
      categoryId: cat(item.category),
      name: item.name,
      description: item.description,
      priceInr: item.priceInr,
      diet: item.diet,
      isJain: item.isJain ?? false,
      spiceLevel: item.spiceLevel ?? 0,
      allergens: item.allergens ?? [],
      isAvailable: item.isAvailable ?? true,
      isSignature: item.isSignature ?? false,
      sortOrder: index,
    })),
  )

  /* --------------------------- Guests --------------------------- */

  const guestSeed = [
    { phone: '+919845011221', name: 'Ananya Rao', email: 'ananya.rao@example.com', tags: ['Regular', 'Family'], visitCount: 9, marketingOptIn: true, lastSeen: 4, birthday: addDaysToDateString(today, 2), source: 'qr' },
    { phone: '+919845011222', name: 'Rohit Kulkarni', email: 'rohit.k@example.com', tags: ['Weekend'], visitCount: 4, marketingOptIn: true, lastSeen: 9, birthday: addDaysToDateString(today, 40), source: 'instagram' },
    { phone: '+919845011223', name: 'Meera Iyer', email: 'meera.iyer@example.com', tags: ['VIP'], visitCount: 14, marketingOptIn: true, lastSeen: 2, anniversary: addDaysToDateString(today, 5), source: 'google' },
    { phone: '+919845011224', name: 'Karthik Shetty', email: null, tags: ['Weekend', 'Family'], visitCount: 2, marketingOptIn: false, lastSeen: 46, source: 'website' },
    { phone: '+919845011225', name: 'Sneha Bhaskar', email: 'sneha.b@example.com', tags: ['Regular'], visitCount: 6, marketingOptIn: true, lastSeen: 38, source: 'whatsapp' },
    { phone: '+919845011226', name: 'Vikram Nair', email: 'vikram.nair@example.com', tags: [], visitCount: 1, marketingOptIn: true, lastSeen: 1, source: 'meta_ads' },
    { phone: '+919845011227', name: 'Priya Deshpande', email: 'priya.d@example.com', tags: ['Family'], visitCount: 3, marketingOptIn: false, lastSeen: 18, source: 'website' },
    { phone: '+919845011228', name: 'Arjun Menon', email: 'arjun.menon@example.com', tags: ['VIP', 'Weekend'], visitCount: 7, marketingOptIn: true, lastSeen: 6, source: 'instagram' },
  ]

  const guestRows = await db
    .insert(guests)
    .values(
      guestSeed.map((g) => ({
        restaurantId: restaurant!.id,
        phone: g.phone,
        name: g.name,
        email: g.email,
        birthday: g.birthday ?? null,
        anniversary: g.anniversary ?? null,
        visitCount: g.visitCount,
        lastVisitAt: new Date(Date.now() - g.lastSeen * 86_400_000),
        tags: g.tags,
        marketingOptIn: g.marketingOptIn,
        source: g.source,
      })),
    )
    .returning()
  const guestByPhone = (phone: string) => guestRows.find((g) => g.phone === phone)!

  /* -------------------------- Bookings -------------------------- */

  const bookingSeed = [
    { phone: '+919845011221', guestName: 'Ananya Rao', partySize: 4, date: today, time: '13:00', status: 'seated' as const, occasion: 'Birthday', notes: 'Window table, high chair needed.', source: 'website' as const, optIn: true },
    { phone: '+919845011222', guestName: 'Rohit Kulkarni', partySize: 2, date: today, time: '13:30', status: 'confirmed' as const, occasion: null, notes: 'Anniversary dessert plate.', source: 'qr' as const, optIn: true },
    { phone: '+919845011223', guestName: 'Meera Iyer', partySize: 6, date: today, time: '19:30', status: 'confirmed' as const, occasion: 'Anniversary', notes: 'Quiet corner table.', source: 'website' as const, optIn: true },
    { phone: '+919845011226', guestName: 'Vikram Nair', partySize: 2, date: today, time: '20:00', status: 'confirmed' as const, occasion: null, notes: null, source: 'website' as const, optIn: true },
    { phone: '+919845011228', guestName: 'Arjun Menon', partySize: 8, date: today, time: '20:30', status: 'confirmed' as const, occasion: 'Team dinner', notes: 'One Jain thali, no onion garlic.', source: 'whatsapp' as const, optIn: true },
    { phone: '+919845011227', guestName: 'Priya Deshpande', partySize: 3, date: today, time: '12:30', status: 'completed' as const, occasion: null, notes: null, source: 'website' as const, optIn: false },
    { phone: '+919845011225', guestName: 'Sneha Bhaskar', partySize: 4, date: today, time: '19:00', status: 'no_show' as const, occasion: null, notes: null, source: 'phone' as const, optIn: true },
    { phone: '+919845011224', guestName: 'Karthik Shetty', partySize: 5, date: tomorrow, time: '20:00', status: 'confirmed' as const, occasion: 'Family dinner', notes: 'Two veg, two non-veg.', source: 'website' as const, optIn: false },
    { phone: '+919845011223', guestName: 'Meera Iyer', partySize: 2, date: tomorrow, time: '13:00', status: 'confirmed' as const, occasion: null, notes: null, source: 'website' as const, optIn: true },
    { phone: '+919845011222', guestName: 'Rohit Kulkarni', partySize: 2, date: addDaysToDateString(today, -2), time: '20:00', status: 'completed' as const, occasion: null, notes: null, source: 'qr' as const, optIn: true },
  ]

  const bookingRows = await db
    .insert(bookings)
    .values(
      bookingSeed.map((b, i) => ({
        restaurantId: restaurant!.id,
        guestId: guestByPhone(b.phone).id,
        code: `DG-BK${String(1001 + i)}`,
        guestName: b.guestName,
        guestPhone: b.phone,
        guestEmail: guestByPhone(b.phone).email,
        partySize: b.partySize,
        bookingDate: b.date,
        bookingTime: b.time,
        status: b.status,
        occasion: b.occasion,
        notes: b.notes,
        source: b.source,
        marketingOptIn: b.optIn,
      })),
    )
    .returning()

  /* --------------------------- Vouchers ------------------------- */

  await db.insert(vouchers).values([
    { restaurantId: restaurant!.id, code: 'DG-492K', title: 'Complimentary dessert on weekday dine-in', description: 'One dessert per table, Monday to Thursday, dine-in only.', guestId: guestByPhone('+919845011221').id, issuedToPhone: '+919845011221', status: 'active', expiresAt: new Date(Date.now() + 21 * 86_400_000) },
    { restaurantId: restaurant!.id, code: 'DG-7XQ2', title: '10% off your next family dinner', description: 'Valid on food bill above ₹1,500 for parties of 4 or more.', guestId: guestByPhone('+919845011224').id, issuedToPhone: '+919845011224', status: 'active', expiresAt: new Date(Date.now() + 45 * 86_400_000) },
    { restaurantId: restaurant!.id, code: 'DG-M8P4', title: 'Free kokum cooler for two', description: 'Welcome back offer for returning guests.', guestId: guestByPhone('+919845011225').id, issuedToPhone: '+919845011225', status: 'active', expiresAt: new Date(Date.now() + 14 * 86_400_000) },
    { restaurantId: restaurant!.id, code: 'DG-3HJT', title: 'Complimentary gulab jamun cheesecake', description: 'Weekday dessert voucher.', guestId: guestByPhone('+919845011223').id, issuedToPhone: '+919845011223', status: 'redeemed', expiresAt: new Date(Date.now() + 10 * 86_400_000), redeemedAt: new Date(Date.now() - 5 * 86_400_000), redeemedByUserId: owner!.id },
  ])

  /* --------------------------- Enquiries ------------------------ */

  await db.insert(enquiries).values([
    { restaurantId: restaurant!.id, name: 'Ritu Malhotra', phone: '+919845011301', email: 'ritu.m@example.com', kind: 'Private dining', preferredDate: addDaysToDateString(today, 6), partySize: 24, message: 'Looking for a family engagement dinner for 24 people. Can we get a set menu?', status: 'new', source: 'website' },
    { restaurantId: restaurant!.id, name: 'Siddharth Jain', phone: '+919845011302', email: 'sid.jain@example.com', kind: 'Catering', preferredDate: addDaysToDateString(today, 15), partySize: 120, message: 'Office annual day catering — need pure veg and Jain counters. Please share per-plate options.', status: 'contacted', source: 'google' },
    { restaurantId: restaurant!.id, name: 'Nandini Prakash', phone: '+919845011303', email: null, kind: 'Corporate event', preferredDate: addDaysToDateString(today, 22), partySize: 40, message: 'Quarterly team dinner with projector setup. Budget around ₹1,200 per head.', status: 'closed', source: 'whatsapp' },
  ])

  /* --------------------------- WhatsApp ------------------------- */

  await db.insert(whatsappRules).values([
    { restaurantId: restaurant!.id, keyword: 'location', response: 'DineGrowth Example is in Indiranagar, Bengaluru 560038. Map pin: https://maps.google.com/?q=Indiranagar+Bengaluru', sortOrder: 0, hitCount: 48 },
    { restaurantId: restaurant!.id, keyword: 'timings', response: 'We serve lunch 12:00–3:00 PM and dinner 7:00–11:00 PM, all days. Kitchen stops accepting orders 30 minutes before close.', sortOrder: 1, hitCount: 63 },
    { restaurantId: restaurant!.id, keyword: 'menu', response: 'Here is our live menu with prices: https://app.dinegrowth.in/r/dinegrowth-example — you can order direct or book a table right from it.', sortOrder: 2, hitCount: 71 },
    { restaurantId: restaurant!.id, keyword: 'book', response: 'Book a table in 20 seconds here: https://app.dinegrowth.in/r/dinegrowth-example?book=1 — we will confirm instantly on WhatsApp.', sortOrder: 3, hitCount: 39 },
    { restaurantId: restaurant!.id, keyword: 'jain', response: 'Yes! We prepare Jain versions of our veg starters, breads and dal with no onion, garlic or root vegetables. Mention it when booking and the kitchen will take care.', sortOrder: 4, hitCount: 22 },
    { restaurantId: restaurant!.id, keyword: 'pure veg', response: 'We are not a pure-veg kitchen, but we have separate prep stations, a dedicated tandoor section and a Jain menu marked on every dish.', sortOrder: 5, hitCount: 17 },
  ])

  /* ----------------------- Tracking links ----------------------- */

  const links = await db
    .insert(trackingLinks)
    .values([
      { restaurantId: restaurant!.id, code: 'igbio01', label: 'Instagram bio', channel: 'instagram', destinationPath: '/r/dinegrowth-example?src=instagram', clicks: 412, conversions: 31 },
      { restaurantId: restaurant!.id, code: 'gbpweb1', label: 'Google Business Profile website', channel: 'google', destinationPath: '/r/dinegrowth-example?src=google', clicks: 355, conversions: 42 },
      { restaurantId: restaurant!.id, code: 'gbpbook', label: 'Google booking link', channel: 'google', destinationPath: '/r/dinegrowth-example?src=google', clicks: 188, conversions: 27 },
      { restaurantId: restaurant!.id, code: 'metads1', label: 'Meta weekend ads', channel: 'meta_ads', destinationPath: '/r/dinegrowth-example?src=meta_ads', clicks: 274, conversions: 14 },
      { restaurantId: restaurant!.id, code: 'table01', label: 'Table tent — 12 tables', channel: 'table_tent', destinationPath: '/r/dinegrowth-example?src=table_tent', clicks: 96, conversions: 21 },
      { restaurantId: restaurant!.id, code: 'flyins1', label: 'Takeaway bill insert flyer', channel: 'takeaway_flyer', destinationPath: '/r/dinegrowth-example?src=takeaway_flyer', clicks: 64, conversions: 12 },
      { restaurantId: restaurant!.id, code: 'revstd1', label: 'Counter review stand', channel: 'review_stand', destinationPath: '/r/dinegrowth-example/review', clicks: 143, conversions: 0 },
    ])
    .returning()
  const link = (code: string) => links.find((l) => l.code === code)!

  const events: Array<typeof trackingEvents.$inferInsert> = []
  const eventPlan: Array<{ code: string; type: 'click' | 'booking' | 'review_click' | 'enquiry' | 'voucher_redemption'; count: number; daysAgo: number }> = [
    { code: 'igbio01', type: 'click', count: 64, daysAgo: 20 },
    { code: 'igbio01', type: 'booking', count: 9, daysAgo: 14 },
    { code: 'gbpweb1', type: 'click', count: 70, daysAgo: 18 },
    { code: 'gbpweb1', type: 'booking', count: 11, daysAgo: 10 },
    { code: 'gbpbook', type: 'click', count: 38, daysAgo: 12 },
    { code: 'gbpbook', type: 'booking', count: 8, daysAgo: 6 },
    { code: 'metads1', type: 'click', count: 58, daysAgo: 16 },
    { code: 'metads1', type: 'booking', count: 5, daysAgo: 8 },
    { code: 'table01', type: 'click', count: 25, daysAgo: 11 },
    { code: 'table01', type: 'booking', count: 7, daysAgo: 4 },
    { code: 'flyins1', type: 'click', count: 19, daysAgo: 9 },
    { code: 'flyins1', type: 'booking', count: 4, daysAgo: 3 },
    { code: 'revstd1', type: 'click', count: 31, daysAgo: 7 },
    { code: 'revstd1', type: 'review_click', count: 12, daysAgo: 5 },
  ]
  for (const plan of eventPlan) {
    for (let i = 0; i < plan.count; i++) {
      const offsetDays = plan.daysAgo + (i % 5)
      events.push({
        restaurantId: restaurant!.id,
        trackingLinkId: link(plan.code).id,
        type: plan.type,
        metadata: { channel: link(plan.code).channel, seeded: true },
        createdAt: new Date(Date.now() - offsetDays * 86_400_000 - i * 3_600_000),
      })
    }
  }
  await db.insert(trackingEvents).values(events)

  /* -------------------------- Feedback -------------------------- */

  await db.insert(feedbackResponses).values([
    { restaurantId: restaurant!.id, guestId: guestByPhone('+919845011223').id, bookingId: bookingRows[9]!.id, channel: 'whatsapp', rating: 5, comment: 'The laal maas was outstanding. Please keep the corner table for us next time!', googleClickAt: new Date(Date.now() - 2 * 86_400_000) },
    { restaurantId: restaurant!.id, guestId: guestByPhone('+919845011222').id, bookingId: bookingRows[9]!.id, channel: 'whatsapp', rating: 4, comment: 'Great food, service was a little slow between courses.', googleClickAt: null },
    { restaurantId: restaurant!.id, guestId: guestByPhone('+919845011224').id, bookingId: null, channel: 'public', rating: 2, comment: 'Biryani arrived lukewarm on Saturday night and we waited 25 minutes for the table.', alertedManager: true },
  ])

  /* ------------------------- Message logs ----------------------- */

  await db.insert(messageLogs).values([
    { restaurantId: restaurant!.id, channel: 'whatsapp', kind: 'booking_confirmation', toAddress: '+919845011221', guestId: guestByPhone('+919845011221').id, bookingId: bookingRows[0]!.id, status: 'dry_run', provider: 'whatsapp_cloud', bodyPreview: 'Table confirmed at DineGrowth Example for today, 1:00 PM.' },
    { restaurantId: restaurant!.id, channel: 'whatsapp', kind: 'review_checkin', toAddress: '+919845011223', guestId: guestByPhone('+919845011223').id, bookingId: bookingRows[9]!.id, status: 'dry_run', provider: 'whatsapp_cloud', bodyPreview: 'How was your visit to DineGrowth Example? Tap to rate 1–5.' },
    { restaurantId: restaurant!.id, channel: 'email', kind: 'feedback_alert', toAddress: OWNER_EMAIL, status: 'dry_run', provider: 'brevo', subject: '2/5 private feedback — call Karthik Shetty', bodyPreview: 'A guest rated their recent visit 2 out of 5 and left private feedback.' },
    { restaurantId: restaurant!.id, channel: 'email', kind: 'weekly_digest', toAddress: OWNER_EMAIL, status: 'dry_run', provider: 'brevo', subject: 'Monday digest — DineGrowth Example', bodyPreview: 'Your week in covers, new guests and review clicks.' },
  ])

  console.log(`Seeded ${restaurant!.name} (${SLUG}) for ${OWNER_EMAIL}`)
}

seed()
  .then(async () => {
    await pool.end()
  })
  .catch(async (error) => {
    console.error('Seed failed:', error)
    await pool.end()
    process.exit(1)
  })
