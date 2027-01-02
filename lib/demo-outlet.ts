import type { PublicMenuCategory, PublicRestaurantView } from '@/lib/services/public'
import type { RestaurantBranding, RestaurantOrderConfig, RestaurantSocialLinks } from '@/lib/branding'

export const DEMO_SLUG = 'dinegrowth-example'
export const DEMO_RESTAURANT_ID = '00000000-0000-4000-8000-00000000d300'
export const DEMO_TABLE_PIN = '1234'

export function isDemoSlug(slug: string): boolean {
  return slug.trim().toLowerCase() === DEMO_SLUG
}

export const DEMO_BRANDING: RestaurantBranding = {
  themeId: 'heritage_crimson',
  primaryColor: '#800e16',
  accentColor: '#b05c60',
  fontPreset: 'editorial_serif',
  radiusPreset: 'soft',
  heroLayout: 'split',
  announcementText: '',
  showPriceTags: true,
  showAllergens: true,
  showSpiceLevel: true,
  showSearch: true,
  showSocials: true,
}

export const DEMO_SOCIALS: RestaurantSocialLinks = {
  instagram: 'https://instagram.com/dinegrowth',
  website: 'https://dinegrowth.in',
}

export const DEMO_ORDER_CONFIG: RestaurantOrderConfig = {
  enableDineInOrdering: true,
  enableTableBookings: true,
  enableWaiterPortal: true,
  enableKitchenPortal: true,
  enableVouchers: true,
  enablePrivateDining: true,
  enableFloorMap: true,
  enable3dFloorMap: false,
  enableQrStudio: true,
  enableReviews: true,
  enableFinance: true,
  enablePayments: true,
  enableStaffPortal: true,
  enableLinks: true,
  enableAutomation: true,
  enableAnalytics: true,
  orderFlow: 'waiter_verified',
  requireTableNumber: true,
  requireGuestPhone: false,
  allowAddOnRounds: true,
  gstPercent: 5,
  serviceChargePercent: 0,
  soundAlerts: true,
}

export const DEMO_RESTAURANT_VIEW: PublicRestaurantView = {
  id: DEMO_RESTAURANT_ID,
  slug: DEMO_SLUG,
  name: 'DineGrowth Garden Café',
  city: 'Bengaluru',
  locality: 'Indiranagar · Sandbox Demo',
  cuisine: 'Pure Veg · Artisan Café · Modern Indian',
  format: 'All-day vegetarian café & dining room',
  description:
    'Interactive demo restaurant built on DineGrowth OS. Browse the menu, test table bookings, or send an enquiry — nothing real is stored or charged.',
  phone: '+918040000000',
  whatsappNumber: '918040000000',
  googleReviewUrl: null,
  googleMapsUrl: null,
  logoUrl: '/logo.webp',
  coverImageUrl: '/images/example-cover.jpg',
  operatingHours: 'Tue–Sun · 8:30 AM – 10:30 PM',
  isAcceptingBookings: true,
}

export const DEMO_CATEGORIES: PublicMenuCategory[] = [
  {
    id: 'demo-cat-starters',
    name: 'Small Plates & Starters',
    description: 'Pure vegetarian plates crafted for sharing.',
    items: [
      {
        id: 'demo-item-1',
        name: 'Truffle Paneer Skewers',
        description: 'Char-grilled cottage cheese glazed with herb butter and smoked paprika.',
        priceInr: 340,
        diet: 'veg',
        isJain: true,
        spiceLevel: 1,
        allergens: ['Dairy'],
        isAvailable: true,
        isSignature: true,
      },
      {
        id: 'demo-item-2',
        name: 'Avocado & Corn Chaat',
        description: 'Roasted sweet corn, crisp papdi, pomegranate pearls, and lime-mint dressing.',
        priceInr: 295,
        diet: 'veg',
        isJain: true,
        spiceLevel: 1,
        allergens: ['Gluten'],
        isAvailable: true,
        isSignature: false,
      },
      {
        id: 'demo-item-3',
        name: 'Crispy Lotus Stem',
        description: 'Tossed with toasted sesame, jaggery reduction, and cracked black pepper.',
        priceInr: 310,
        diet: 'veg',
        isJain: false,
        spiceLevel: 2,
        allergens: ['Sesame'],
        isAvailable: true,
        isSignature: false,
      },
    ],
  },
  {
    id: 'demo-cat-mains',
    name: 'Signature Mains',
    description: 'House favourites prepared fresh to order. Jain options available.',
    items: [
      {
        id: 'demo-item-4',
        name: 'Smoked Dal Makhani',
        description: 'Slow-simmered black lentils finished with cultured butter and sourdough kulcha.',
        priceInr: 420,
        diet: 'veg',
        isJain: false,
        spiceLevel: 1,
        allergens: ['Dairy', 'Gluten'],
        isAvailable: true,
        isSignature: true,
      },
      {
        id: 'demo-item-5',
        name: 'Wood-Fired Burrata Flatbread',
        description: 'San Marzano tomato confit, torn burrata, basil oil, and sea salt flakes.',
        priceInr: 495,
        diet: 'veg',
        isJain: true,
        spiceLevel: 0,
        allergens: ['Dairy', 'Gluten'],
        isAvailable: true,
        isSignature: true,
      },
      {
        id: 'demo-item-6',
        name: 'Wild Mushroom Risotto',
        description: 'Carnaroli rice, aged parmesan, roasted thyme, and truffle oil drizzle.',
        priceInr: 465,
        diet: 'veg',
        isJain: false,
        spiceLevel: 0,
        allergens: ['Dairy'],
        isAvailable: true,
        isSignature: false,
      },
    ],
  },
  {
    id: 'demo-cat-drinks',
    name: 'Coffee & Cold Brews',
    description: 'Single-estate Chikmagalur beans & botanical coolers.',
    items: [
      {
        id: 'demo-item-7',
        name: 'Filter Kaapi Tiramisu Latte',
        description: 'Chicory espresso blend with velvety oat milk and cocoa dust.',
        priceInr: 220,
        diet: 'veg',
        isJain: true,
        spiceLevel: 0,
        allergens: ['Oats'],
        isAvailable: true,
        isSignature: true,
      },
      {
        id: 'demo-item-8',
        name: 'Kokum & Mint Spritz',
        description: 'House-steeped kokum reduction, sparkling water, and black salt rim.',
        priceInr: 185,
        diet: 'veg',
        isJain: true,
        spiceLevel: 0,
        allergens: [],
        isAvailable: true,
        isSignature: false,
      },
    ],
  },
  {
    id: 'demo-cat-desserts',
    name: 'Desserts',
    description: 'Eggless handcrafted desserts finished to order.',
    items: [
      {
        id: 'demo-item-9',
        name: 'Cardamom Panna Cotta',
        description: 'Silky saffron cream topped with pistachio crumble and rose petals.',
        priceInr: 260,
        diet: 'veg',
        isJain: true,
        spiceLevel: 0,
        allergens: ['Dairy', 'Nuts'],
        isAvailable: true,
        isSignature: true,
      },
    ],
  },
]

export const DEMO_TABLES: Record<string, { label: string; zone: string; qrCode: string }> = {
  DEMO1: { label: 'T1', zone: 'Main Dining', qrCode: 'DEMO1' },
  DEMO2: { label: 'T2', zone: 'Garden Patio', qrCode: 'DEMO2' },
  DEMO3: { label: 'T3', zone: 'Rooftop', qrCode: 'DEMO3' },
}

export function buildDemoSlots(date: string) {
  const times = ['12:00', '12:30', '13:00', '13:30', '14:00', '19:00', '19:30', '20:00', '20:30', '21:00', '21:30']
  return times.map((time, idx) => ({
    time,
    label: time.startsWith('12') || time.startsWith('13') || time.startsWith('14') ? 'Lunch' : 'Dinner',
    remaining: idx === 7 ? 4 : 18,
    available: true,
    date,
  }))
}

export function buildDemoOrderFromInput(input: {
  tableLabel: string
  guestName?: string | null
  guestPhone?: string | null
  notes?: string | null
  items: Array<{ menuItemId: string; quantity: number; isJain?: boolean; notes?: string }>
}) {
  const allItems = DEMO_CATEGORIES.flatMap((c) => c.items)
  const itemMap = new Map(allItems.map((i) => [i.id, i]))

  const lines = input.items
    .map((line) => {
      const m = itemMap.get(line.menuItemId)
      if (!m) return null
      const qty = Math.max(1, Math.min(20, Math.floor(line.quantity || 1)))
      return {
        id: `demo-line-${m.id}`,
        menuItemId: m.id,
        nameSnapshot: m.name,
        priceInrSnapshot: m.priceInr,
        dietSnapshot: m.diet,
        isJainSnapshot: m.isJain,
        station: 'kitchen' as const,
        quantity: qty,
        isJain: Boolean(line.isJain),
        notes: line.notes?.trim() || null,
        prepared: false,
      }
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))

  const subtotalInr = lines.reduce((sum, l) => sum + l.priceInrSnapshot * l.quantity, 0)
  const taxInr = Math.round((subtotalInr * DEMO_ORDER_CONFIG.gstPercent) / 100)
  const totalInr = subtotalInr + taxInr
  const orderNumber = `ORD-DEMO${Math.floor(10 + Math.random() * 89)}`

  return {
    id: `demo-order-${Date.now()}`,
    orderNumber,
    sessionId: `demo-session-${Date.now()}`,
    tableLabel: input.tableLabel.trim() || 'T1',
    guestName: input.guestName?.trim() || null,
    guestPhone: input.guestPhone?.trim() || null,
    source: 'qr',
    status: 'pending_verification' as const,
    notes: input.notes?.trim() || null,
    subtotalInr,
    taxInr,
    serviceChargeInr: 0,
    totalInr,
    assignedToUserId: null,
    assignedToName: 'Demo Waiter',
    createdAt: new Date().toISOString(),
    verifiedAt: null,
    kitchenStartedAt: null,
    readyAt: null,
    servedAt: null,
    items: lines,
  }
}
