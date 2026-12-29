export type FloorMaterial = 'wood' | 'marble' | 'terracotta' | 'grass' | 'deck' | 'slate'

export type FloorPropKind =
  | 'tree'
  | 'fountain'
  | 'bridge'
  | 'pond'
  | 'planter'
  | 'sofa'
  | 'bar'
  | 'stage'
  | 'pillar'
  | 'arch'

export type FloorZone = {
  id: string
  name: string
  floorMaterial: FloorMaterial
  x: number
  y: number
  width: number
  height: number
}

export type FloorProp = {
  id: string
  kind: FloorPropKind
  zone: string
  x: number
  y: number
  rotation: number
  scale: number
}

export type FloorScene = {
  zones: FloorZone[]
  props: FloorProp[]
}

export const FLOOR_MATERIALS: Array<{
  key: FloorMaterial
  label: string
  color: string
  grid: string
  edge: string
}> = [
  { key: 'wood', label: 'Warm Wood', color: '#dcc29e', grid: '#caa97f', edge: '#a68256' },
  { key: 'marble', label: 'Ivory Marble', color: '#f1ede6', grid: '#dfd8cc', edge: '#b9afa1' },
  { key: 'terracotta', label: 'Terracotta', color: '#d79a7e', grid: '#c27e61', edge: '#9a5b42' },
  { key: 'grass', label: 'Garden Lawn', color: '#8ab06f', grid: '#769d5c', edge: '#5a7e43' },
  { key: 'deck', label: 'Teak Deck', color: '#b4875e', grid: '#986c45', edge: '#754e2c' },
  { key: 'slate', label: 'Slate Stone', color: '#b8bec7', grid: '#9aa2ae', edge: '#717a86' },
]

export const FLOOR_PROP_CATALOG: Array<{
  kind: FloorPropKind
  label: string
  category: 'Nature & Water' | 'Seating & Venue' | 'Structure'
}> = [
  { kind: 'tree', label: 'Tree', category: 'Nature & Water' },
  { kind: 'fountain', label: 'Fountain', category: 'Nature & Water' },
  { kind: 'pond', label: 'Water Pond', category: 'Nature & Water' },
  { kind: 'bridge', label: 'Wood Bridge', category: 'Nature & Water' },
  { kind: 'planter', label: 'Planter', category: 'Nature & Water' },
  { kind: 'sofa', label: 'Lounge Sofa', category: 'Seating & Venue' },
  { kind: 'bar', label: 'Bar Counter', category: 'Seating & Venue' },
  { kind: 'stage', label: 'Live Stage', category: 'Seating & Venue' },
  { kind: 'pillar', label: 'Pillar', category: 'Structure' },
  { kind: 'arch', label: 'Entrance Arch', category: 'Structure' },
]

export function getFloorMaterial(key: FloorMaterial | string | undefined) {
  return FLOOR_MATERIALS.find((m) => m.key === key) ?? FLOOR_MATERIALS[0]!
}

export function resolveFloorScene(
  raw: Record<string, unknown> | null | undefined,
  tableZones: string[],
): FloorScene {
  const existingZones = Array.isArray(raw?.zones) ? (raw!.zones as FloorZone[]) : []
  const existingProps = Array.isArray(raw?.props) ? (raw!.props as FloorProp[]) : []

  const zoneNames = new Set(existingZones.map((z) => z.name.toLowerCase()))
  const mergedZones: FloorZone[] = [...existingZones]

  for (const name of tableZones) {
    const clean = name.trim() || 'Main Dining'
    if (!zoneNames.has(clean.toLowerCase())) {
      zoneNames.add(clean.toLowerCase())
      const lower = clean.toLowerCase()
      const guessedMaterial: FloorMaterial =
        lower.includes('garden') || lower.includes('lawn') || lower.includes('courtyard')
          ? 'grass'
          : lower.includes('terrace') || lower.includes('rooftop') || lower.includes('deck')
            ? 'deck'
            : lower.includes('balcony') || lower.includes('patio')
              ? 'terracotta'
              : lower.includes('vip') || lower.includes('lounge')
                ? 'marble'
                : lower.includes('bar')
                  ? 'slate'
                  : 'wood'

      mergedZones.push({
        id: `z-${clean.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        name: clean,
        floorMaterial: guessedMaterial,
        x: 500,
        y: 500,
        width: 920,
        height: 820,
      })
    }
  }

  if (mergedZones.length === 0) {
    mergedZones.push({
      id: 'z-main-dining',
      name: 'Main Dining',
      floorMaterial: 'wood',
      x: 500,
      y: 500,
      width: 920,
      height: 820,
    })
  }

  return {
    zones: mergedZones,
    props: existingProps,
  }
}
