// Client-safe metadata for QR Studio. Keep the heavy SVG generator in lib/qr.ts.
export type PosterTemplate = 'table_tent' | 'takeaway_flyer' | 'review_stand'

export const POSTER_TEMPLATES: Array<{
  key: PosterTemplate
  label: string
  description: string
  printNote: string
  width: number
  height: number
}> = [
  {
    key: 'table_tent',
    label: 'Table menu tent',
    description: 'Stands on every table so guests scan the live menu instead of asking for a PDF.',
    printNote: 'Print A5 (148 × 210 mm) on 300 gsm card, fold as a tent.',
    width: 800,
    height: 1120,
  },
  {
    key: 'takeaway_flyer',
    label: 'Takeaway “Order direct & save” flyer',
    description: 'Bill-insert flyer that turns a Swiggy or Zomato customer into a direct regular.',
    printNote: 'Print A6 (105 × 148 mm) on 170 gsm paper, tuck into every takeaway bag.',
    width: 800,
    height: 1200,
  },
  {
    key: 'review_stand',
    label: 'Counter review stand',
    description: 'A polite nudge at the till: happy guests go to Google, unhappy ones reach you privately.',
    printNote: 'Print A5 or 4 × 6 in on matte card for a clear acrylic stand.',
    width: 800,
    height: 1120,
  },
]
