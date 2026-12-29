// Client-safe metadata for QR Studio. Keep the heavy SVG generator in lib/qr.ts.
export type PosterTemplate =
  | 'table_tent'
  | 'obsidian_luxe'
  | 'modern_split'
  | 'acrylic_minimal'
  | 'takeaway_flyer'
  | 'review_stand'

export const POSTER_TEMPLATES: Array<{
  key: PosterTemplate
  label: string
  badge: string
  description: string
  printNote: string
  width: number
  height: number
}> = [
  {
    key: 'table_tent',
    label: 'Editorial Menu Tent',
    badge: 'Classic',
    description: 'Warm split-headline typography with a clean table badge.',
    printNote: 'A5 (148 × 210 mm) on 300 gsm card, folded as a tent.',
    width: 800,
    height: 1120,
  },
  {
    key: 'obsidian_luxe',
    label: 'Dark Luxury Stand',
    badge: 'Premium',
    description: 'Matte obsidian card with fine brand hairline & high-contrast QR.',
    printNote: 'A5 matte laminated card or black acrylic stand.',
    width: 800,
    height: 1120,
  },
  {
    key: 'modern_split',
    label: 'Split Brand Card',
    badge: 'Bold',
    description: 'Full-bleed brand color header band with floating QR panel.',
    printNote: 'A5 or 5 × 7 in gloss/matte card.',
    width: 800,
    height: 1120,
  },
  {
    key: 'acrylic_minimal',
    label: 'Minimal Counter',
    badge: 'Clean',
    description: 'Gallery whitespace, thin geometric frame & compact mono tag.',
    printNote: '4 × 6 in clear acrylic block or tabletop card.',
    width: 800,
    height: 1120,
  },
  {
    key: 'takeaway_flyer',
    label: 'Takeaway Direct Flyer',
    badge: 'Promo',
    description: 'Bill-insert flyer turning delivery buyers into direct regulars.',
    printNote: 'A6 (105 × 148 mm) on 170 gsm paper for takeaway bags.',
    width: 800,
    height: 1200,
  },
  {
    key: 'review_stand',
    label: 'Review Stand (5-Star)',
    badge: 'Growth',
    description: '5-star counter nudge directing happy diners to Google.',
    printNote: 'A5 or 4 × 6 in matte card at billing desk.',
    width: 800,
    height: 1120,
  },
]
