export type ThemeId =
  | 'heritage_crimson'
  | 'editorial_charcoal'
  | 'coastal_linen'
  | 'botanical_sage'
  | 'saffron_brass'
  | 'minimal_mono'

export type FontPreset = 'editorial_serif' | 'modern_sans' | 'classic_bistro'
export type RadiusPreset = 'sharp' | 'soft' | 'rounded'
export type HeroLayout = 'split' | 'full_bleed' | 'compact'

export type RestaurantBranding = {
  themeId: ThemeId
  primaryColor: string
  accentColor: string
  fontPreset: FontPreset
  radiusPreset: RadiusPreset
  heroLayout: HeroLayout
  announcementText: string
  showPriceTags: boolean
  showAllergens: boolean
  showSpiceLevel: boolean
  showSearch: boolean
  showSocials: boolean
  qrDesign?: Record<string, unknown>
  floorScene?: Record<string, unknown>
  uiTheme?: Record<string, unknown>
  tableQrState?: Record<string, unknown>
  paymentConfig?: Record<string, unknown>
}

export type RestaurantSocialLinks = {
  instagram?: string
  facebook?: string
  twitter?: string
  youtube?: string
  website?: string
  zomato?: string
  swiggy?: string
  tripadvisor?: string
}

export type OrderFlowMode = 'waiter_verified' | 'direct_to_kitchen' | 'waiter_only'

export type RestaurantOrderConfig = {
  enableTableBookings: boolean
  enableDineInOrdering: boolean
  enableWaiterPortal: boolean
  enableKitchenPortal: boolean
  enableVouchers: boolean
  enablePrivateDining: boolean
  enableFloorMap: boolean
  enable3dFloorMap: boolean
  enableQrStudio: boolean
  enableReviews: boolean
  enableFinance: boolean
  enablePayments: boolean
  enableStaffPortal: boolean
  enableLinks: boolean
  enableAutomation: boolean
  enableAnalytics: boolean
  orderFlow: OrderFlowMode
  requireTableNumber: boolean
  requireGuestPhone: boolean
  allowAddOnRounds: boolean
  gstPercent: number
  serviceChargePercent: number
  soundAlerts: boolean
}

export type ThemePreset = {
  id: ThemeId
  name: string
  tagline: string
  paper: string
  surface: string
  ink: string
  muted: string
  line: string
  primaryColor: string
  accentColor: string
  fontPreset: FontPreset
  radiusPreset: RadiusPreset
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'heritage_crimson',
    name: 'Heritage Crimson',
    tagline: 'Warm alabaster paper with deep burgundy accents',
    paper: '#f8f6f2',
    surface: '#ffffff',
    ink: '#241514',
    muted: '#6f605b',
    line: '#e6dfd7',
    primaryColor: '#800e16',
    accentColor: '#b05c60',
    fontPreset: 'editorial_serif',
    radiusPreset: 'soft',
  },
  {
    id: 'editorial_charcoal',
    name: 'Editorial Charcoal',
    tagline: 'Refined monochrome with crisp architectural ink',
    paper: '#f6f6f5',
    surface: '#ffffff',
    ink: '#171717',
    muted: '#666666',
    line: '#e3e3e0',
    primaryColor: '#1f1f1f',
    accentColor: '#737373',
    fontPreset: 'modern_sans',
    radiusPreset: 'sharp',
  },
  {
    id: 'coastal_linen',
    name: 'Coastal Linen',
    tagline: 'Sun-washed ivory paired with deep coastal navy',
    paper: '#f5f7fa',
    surface: '#ffffff',
    ink: '#122236',
    muted: '#58697d',
    line: '#dce3ec',
    primaryColor: '#1b3b6f',
    accentColor: '#4c72a8',
    fontPreset: 'editorial_serif',
    radiusPreset: 'soft',
  },
  {
    id: 'botanical_sage',
    name: 'Botanical Sage',
    tagline: 'Creamy linen with calm forest & herb greens',
    paper: '#f5f6f1',
    surface: '#ffffff',
    ink: '#1d291e',
    muted: '#5c695d',
    line: '#dde2d5',
    primaryColor: '#2d5a3c',
    accentColor: '#6d9478',
    fontPreset: 'classic_bistro',
    radiusPreset: 'rounded',
  },
  {
    id: 'saffron_brass',
    name: 'Amber & Espresso',
    tagline: 'Sandstone warmth highlighted with burnished brass',
    paper: '#faf6ef',
    surface: '#ffffff',
    ink: '#2b1e14',
    muted: '#756254',
    line: '#eadfce',
    primaryColor: '#9c5a18',
    accentColor: '#c98842',
    fontPreset: 'editorial_serif',
    radiusPreset: 'soft',
  },
  {
    id: 'minimal_mono',
    name: 'Minimal Stone',
    tagline: 'Ultra-clean pure canvas with quiet graphite tone',
    paper: '#ffffff',
    surface: '#f8f8f8',
    ink: '#141414',
    muted: '#6e6e6e',
    line: '#e8e8e8',
    primaryColor: '#2c2c2c',
    accentColor: '#8c8c8c',
    fontPreset: 'modern_sans',
    radiusPreset: 'rounded',
  },
]

export const DEFAULT_BRANDING: RestaurantBranding = {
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

export const DEFAULT_ORDER_CONFIG: RestaurantOrderConfig = {
  enableTableBookings: true,
  enableDineInOrdering: true,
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

export function getThemePreset(id: ThemeId | string | undefined): ThemePreset {
  return THEME_PRESETS.find((t) => t.id === id) ?? THEME_PRESETS[0]!
}

export function resolveBranding(raw: Partial<RestaurantBranding> | null | undefined): RestaurantBranding {
  const base = getThemePreset(raw?.themeId)
  return {
    ...DEFAULT_BRANDING,
    themeId: base.id,
    primaryColor: raw?.primaryColor || base.primaryColor,
    accentColor: raw?.accentColor || base.accentColor,
    fontPreset: raw?.fontPreset || base.fontPreset,
    radiusPreset: raw?.radiusPreset || base.radiusPreset,
    heroLayout: raw?.heroLayout || 'split',
    announcementText: raw?.announcementText ?? '',
    showPriceTags: raw?.showPriceTags ?? true,
    showAllergens: raw?.showAllergens ?? true,
    showSpiceLevel: raw?.showSpiceLevel ?? true,
    showSearch: raw?.showSearch ?? true,
    showSocials: raw?.showSocials ?? true,
    ...(raw?.qrDesign ? { qrDesign: raw.qrDesign } : {}),
    ...(raw?.floorScene ? { floorScene: raw.floorScene } : {}),
    ...(raw?.uiTheme ? { uiTheme: raw.uiTheme } : {}),
    ...(raw?.tableQrState ? { tableQrState: raw.tableQrState } : {}),
    ...(raw?.paymentConfig ? { paymentConfig: raw.paymentConfig } : {}),
  }
}

export function resolveOrderConfig(raw: Partial<RestaurantOrderConfig> | null | undefined): RestaurantOrderConfig {
  return {
    ...DEFAULT_ORDER_CONFIG,
    ...(raw ?? {}),
    gstPercent: Math.max(0, Math.min(28, Number(raw?.gstPercent ?? DEFAULT_ORDER_CONFIG.gstPercent))),
    serviceChargePercent: Math.max(0, Math.min(20, Number(raw?.serviceChargePercent ?? DEFAULT_ORDER_CONFIG.serviceChargePercent))),
  }
}

export function brandingRadiusPx(preset: RadiusPreset): { card: string; button: string; input: string } {
  if (preset === 'sharp') return { card: '4px', button: '6px', input: '4px' }
  if (preset === 'rounded') return { card: '24px', button: '999px', input: '14px' }
  return { card: '16px', button: '999px', input: '10px' }
}

export function brandingFontFamily(preset: FontPreset): { heading: string; body: string } {
  if (preset === 'modern_sans') {
    return {
      heading: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
      body: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
    }
  }
  if (preset === 'classic_bistro') {
    return {
      heading: "'Newsreader', Georgia, serif",
      body: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
    }
  }
  return {
    heading: "'Newsreader', Georgia, serif",
    body: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
  }
}

export function brandingCssVars(raw: Partial<RestaurantBranding> | null | undefined): Record<string, string> {
  const b = resolveBranding(raw)
  const theme = getThemePreset(b.themeId)
  const radii = brandingRadiusPx(b.radiusPreset)
  const fonts = brandingFontFamily(b.fontPreset)
  return {
    '--paper': theme.paper,
    '--white': theme.surface,
    '--ink': theme.ink,
    '--muted': theme.muted,
    '--line': theme.line,
    '--red': b.primaryColor,
    '--red-deep': b.primaryColor,
    '--rose': b.accentColor,
    '--brand-card-radius': radii.card,
    '--brand-btn-radius': radii.button,
    '--brand-input-radius': radii.input,
    '--brand-heading-font': fonts.heading,
    '--brand-body-font': fonts.body,
  }
}
