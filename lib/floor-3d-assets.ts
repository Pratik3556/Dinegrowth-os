import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { FloorMaterial, FloorProp } from '@/lib/floor-scene'
import { getFloorMaterial } from '@/lib/floor-scene'

// Deterministic lightweight PRNG so textures & props look rich and never flicker on re-render
function seededRand(seed: number): () => number {
  let s = (seed * 1664525 + 1013904223) >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return (s >>> 0) / 4294967296
  }
}

/* ------------------------------------------------------------------ */
/* Procedural PBR Canvas Textures (zero external assets, instant load) */
/* ------------------------------------------------------------------ */

export function createFloorPbrTextures(material: FloorMaterial): {
  map: THREE.CanvasTexture
  bumpMap: THREE.CanvasTexture
} {
  const mat = getFloorMaterial(material)
  const size = 512
  const colCanvas = document.createElement('canvas')
  colCanvas.width = size
  colCanvas.height = size
  const ctx = colCanvas.getContext('2d')!

  const bumpCanvas = document.createElement('canvas')
  bumpCanvas.width = size
  bumpCanvas.height = size
  const bctx = bumpCanvas.getContext('2d')!
  bctx.fillStyle = '#808080'
  bctx.fillRect(0, 0, size, size)

  const rand = seededRand(material.length * 131 + 17)
  ctx.fillStyle = mat.color
  ctx.fillRect(0, 0, size, size)

  if (material === 'wood' || material === 'deck') {
    const plankH = material === 'deck' ? 42 : 32
    for (let y = 0, row = 0; y < size; y += plankH, row += 1) {
      const shade = (rand() - 0.5) * 22
      ctx.fillStyle = shade >= 0 ? `rgba(255,244,225,${shade / 255})` : `rgba(26,14,8,${-shade / 255})`
      ctx.fillRect(0, y, size, plankH)

      // Organic wood grain streaks along each plank
      for (let g = 0; g < 16; g += 1) {
        const gy = y + rand() * plankH
        ctx.strokeStyle = rand() > 0.5 ? 'rgba(54,30,14,0.12)' : 'rgba(255,235,205,0.09)'
        ctx.lineWidth = 0.8 + rand() * 1.4
        ctx.beginPath()
        ctx.moveTo(0, gy)
        ctx.bezierCurveTo(
          size * 0.33,
          gy + (rand() - 0.5) * 5,
          size * 0.66,
          gy + (rand() - 0.5) * 5,
          size,
          gy,
        )
        ctx.stroke()

        bctx.strokeStyle = rand() > 0.5 ? 'rgba(100,100,100,0.45)' : 'rgba(165,165,165,0.35)'
        bctx.lineWidth = 1
        bctx.beginPath()
        bctx.moveTo(0, gy)
        bctx.lineTo(size, gy)
        bctx.stroke()
      }

      // Subtle knot occasionally
      if (rand() > 0.55) {
        const kx = 40 + rand() * (size - 80)
        const ky = y + plankH * (0.3 + rand() * 0.4)
        ctx.fillStyle = 'rgba(42,24,12,0.18)'
        ctx.beginPath()
        ctx.ellipse(kx, ky, 9 + rand() * 6, 3.5 + rand() * 2, 0, 0, Math.PI * 2)
        ctx.fill()
      }

      // Recessed horizontal plank seam
      ctx.strokeStyle = 'rgba(25,14,8,0.35)'
      ctx.lineWidth = material === 'deck' ? 2.5 : 1.5
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(size, y)
      ctx.stroke()

      bctx.strokeStyle = '#202020'
      bctx.lineWidth = material === 'deck' ? 3 : 2
      bctx.beginPath()
      bctx.moveTo(0, y)
      bctx.lineTo(size, y)
      bctx.stroke()

      // Staggered vertical plank joints
      const offset = (row % 2) * 128 + (row % 3) * 42
      for (let x = offset % 256; x < size; x += 256) {
        ctx.strokeStyle = 'rgba(25,14,8,0.28)'
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x, y + plankH)
        ctx.stroke()

        bctx.strokeStyle = '#282828'
        bctx.lineWidth = 2
        bctx.beginPath()
        bctx.moveTo(x, y)
        bctx.lineTo(x, y + plankH)
        bctx.stroke()
      }
    }
  } else if (material === 'grass') {
    for (let i = 0; i < 65; i += 1) {
      const px = rand() * size
      const py = rand() * size
      const r = 18 + rand() * 44
      const grad = ctx.createRadialGradient(px, py, 2, px, py, r)
      grad.addColorStop(0, rand() > 0.5 ? 'rgba(98,158,76,0.22)' : 'rgba(34,72,26,0.22)')
      grad.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = grad
      ctx.fillRect(px - r, py - r, r * 2, r * 2)
    }
    for (let i = 0; i < 1800; i += 1) {
      const rx = rand() * size
      const ry = rand() * size
      const len = 4 + rand() * 8
      const ang = -Math.PI / 2 + (rand() - 0.5) * 0.9
      ctx.strokeStyle =
        rand() > 0.65
          ? 'rgba(132,190,94,0.34)'
          : rand() > 0.3
            ? 'rgba(48,98,38,0.32)'
            : 'rgba(182,214,128,0.22)'
      ctx.lineWidth = 1.1
      ctx.beginPath()
      ctx.moveTo(rx, ry)
      ctx.lineTo(rx + Math.cos(ang) * len, ry + Math.sin(ang) * len)
      ctx.stroke()

      bctx.strokeStyle = rand() > 0.5 ? '#a8a8a8' : '#585858'
      bctx.beginPath()
      bctx.moveTo(rx, ry)
      bctx.lineTo(rx + Math.cos(ang) * len, ry + Math.sin(ang) * len)
      bctx.stroke()
    }
  } else {
    // Marble / Terrazzo / Checker tile with subtle mineral veining and recessed grout
    const step = material === 'marble' ? 128 : 64
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const checker = ((x + y) / step) % 2 === 0
        ctx.fillStyle = checker ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)'
        ctx.fillRect(x, y, step, step)

        // Delicate veining for marble / stone
        if (material === 'marble') {
          for (let v = 0; v < 4; v += 1) {
            ctx.strokeStyle = rand() > 0.45 ? 'rgba(220,224,232,0.16)' : 'rgba(182,164,132,0.14)'
            ctx.lineWidth = 0.8 + rand() * 1.4
            const sx = x + rand() * step
            const sy = y + rand() * step
            ctx.beginPath()
            ctx.moveTo(sx, sy)
            ctx.bezierCurveTo(
              sx + (rand() - 0.5) * 60,
              sy + (rand() - 0.5) * 60,
              sx + (rand() - 0.5) * 80,
              sy + (rand() - 0.5) * 80,
              x + rand() * step,
              y + rand() * step,
            )
            ctx.stroke()
          }
        } else {
          // Terrazzo mineral flecks
          for (let f = 0; f < 18; f += 1) {
            ctx.fillStyle =
              rand() > 0.6
                ? 'rgba(130,115,102,0.18)'
                : rand() > 0.3
                  ? 'rgba(255,255,255,0.32)'
                  : 'rgba(182,138,108,0.18)'
            ctx.beginPath()
            ctx.arc(x + rand() * step, y + rand() * step, 1 + rand() * 2.2, 0, Math.PI * 2)
            ctx.fill()
          }
        }

        ctx.strokeStyle = mat.grid
        ctx.lineWidth = 2
        ctx.strokeRect(x, y, step, step)
        bctx.strokeStyle = '#303030'
        bctx.lineWidth = 2.5
        bctx.strokeRect(x, y, step, step)
      }
    }
  }

  const map = new THREE.CanvasTexture(colCanvas)
  map.wrapS = THREE.RepeatWrapping
  map.wrapT = THREE.RepeatWrapping
  map.repeat.set(3, 2.5)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4

  const bumpMap = new THREE.CanvasTexture(bumpCanvas)
  bumpMap.wrapS = THREE.RepeatWrapping
  bumpMap.wrapT = THREE.RepeatWrapping
  bumpMap.repeat.set(3, 2.5)

  return { map, bumpMap }
}

let cachedWalnutTex: THREE.CanvasTexture | null = null
export function getWalnutTexture(): THREE.CanvasTexture {
  if (cachedWalnutTex) return cachedWalnutTex
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#5c3a24'
  ctx.fillRect(0, 0, 256, 256)
  const rand = seededRand(902)
  for (let y = 0; y < 256; y += 2) {
    ctx.strokeStyle = rand() > 0.5 ? 'rgba(34,18,9,0.22)' : 'rgba(148,102,68,0.18)'
    ctx.lineWidth = 1 + rand() * 1.5
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(85, y + (rand() - 0.5) * 6, 170, y + (rand() - 0.5) * 6, 256, y)
    ctx.stroke()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  cachedWalnutTex = tex
  return tex
}

let cachedQrTentTex: THREE.CanvasTexture | null = null
export function getQrTentTexture(): THREE.CanvasTexture {
  if (cachedQrTentTex) return cachedQrTentTex
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 160
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#f8f3ea'
  ctx.fillRect(0, 0, 128, 160)
  ctx.strokeStyle = '#c9a35f'
  ctx.lineWidth = 6
  ctx.strokeRect(5, 5, 118, 150)

  // Miniature decorative QR grid
  ctx.fillStyle = '#241812'
  const startX = 28
  const startY = 30
  const cell = 8
  const rand = seededRand(4242)
  for (let r = 0; r < 9; r += 1) {
    for (let col = 0; col < 9; col += 1) {
      const corner = (r < 3 && col < 3) || (r < 3 && col >= 6) || (r >= 6 && col < 3)
      if (corner || rand() > 0.45) {
        ctx.fillRect(startX + col * cell, startY + r * cell, cell - 1, cell - 1)
      }
    }
  }
  ctx.fillStyle = '#6c523c'
  ctx.font = 'bold 12px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('SCAN MENU', 64, 130)

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  cachedQrTentTex = tex
  return tex
}

/* ------------------------------------------------------------------ */
/* Shared realistic materials                                          */
/* ------------------------------------------------------------------ */

const BRASS_MAT = () =>
  new THREE.MeshStandardMaterial({ color: '#c7a25a', metalness: 0.85, roughness: 0.24 })

const DARK_IRON_MAT = () =>
  new THREE.MeshStandardMaterial({ color: '#2b2826', metalness: 0.65, roughness: 0.42 })

const GLASS_MAT = () =>
  new THREE.MeshPhysicalMaterial({
    color: '#e6f2f7',
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.56,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
  })

const PORCELAIN_MAT = () =>
  new THREE.MeshPhysicalMaterial({
    color: '#fbf9f5',
    roughness: 0.18,
    clearcoat: 0.7,
    clearcoatRoughness: 0.14,
  })

/* ------------------------------------------------------------------ */
/* Mid-Century Upholstered Café / Fine-Dining Chair                    */
/* ------------------------------------------------------------------ */

export function buildRealisticChair(cushionColor: string, woodColor: string): THREE.Group {
  const g = new THREE.Group()
  const wood = new THREE.MeshStandardMaterial({ color: woodColor, roughness: 0.52, metalness: 0.05 })
  const brass = BRASS_MAT()
  const cushion = new THREE.MeshPhysicalMaterial({
    color: cushionColor,
    roughness: 0.82,
    sheen: 0.65,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color('#fff5e6'),
  })

  // Rounded upholstered seat cushion
  const seat = new THREE.Mesh(new RoundedBoxGeometry(0.47, 0.09, 0.45, 3, 0.035), cushion)
  seat.position.y = 0.44
  seat.castShadow = true
  seat.receiveShadow = true
  g.add(seat)

  // Under-seat wooden frame
  const apron = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.04, 0.4, 2, 0.015), wood)
  apron.position.y = 0.39
  g.add(apron)

  // Curved wrap-around velvet backrest
  const backGeo = new THREE.CylinderGeometry(0.24, 0.225, 0.34, 18, 1, true, Math.PI * 0.65, Math.PI * 0.7)
  const backShell = new THREE.Mesh(
    backGeo,
    new THREE.MeshPhysicalMaterial({
      color: cushionColor,
      roughness: 0.8,
      sheen: 0.7,
      sheenColor: new THREE.Color('#fff5e6'),
      side: THREE.DoubleSide,
    }),
  )
  backShell.position.set(0, 0.64, 0.01)
  backShell.castShadow = true
  g.add(backShell)

  // Plush rounded backrest cap
  const backPad = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.32, 0.08, 3, 0.032), cushion)
  backPad.position.set(0, 0.64, -0.2)
  backPad.rotation.x = -0.14
  backPad.castShadow = true
  g.add(backPad)

  // Tapered splayed walnut legs with brass foot ferrules
  const legSpecs: Array<[number, number, number, number]> = [
    [-0.17, -0.16, 0.08, -0.1],
    [0.17, -0.16, -0.08, -0.1],
    [-0.17, 0.16, 0.08, 0.08],
    [0.17, 0.16, -0.08, 0.08],
  ]
  for (const [lx, lz, rz, rx] of legSpecs) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.015, 0.42, 8), wood)
    leg.position.set(lx, 0.21, lz)
    leg.rotation.set(rx, 0, rz)
    leg.castShadow = true
    g.add(leg)

    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.015, 0.06, 8), brass)
    ferrule.position.set(lx * 1.07, 0.03, lz * 1.07)
    g.add(ferrule)
  }

  return g
}

/* ------------------------------------------------------------------ */
/* Articulated Realistic Seated Guests                                 */
/* ------------------------------------------------------------------ */

const GUEST_OUTFITS = [
  { top: '#2f4858', bottom: '#23262d' },
  { top: '#b85c4a', bottom: '#d8cec1' },
  { top: '#4b6b57', bottom: '#2f2d2a' },
  { top: '#d6c3a5', bottom: '#3a4a5e' },
  { top: '#6d4c5b', bottom: '#282528' },
  { top: '#2c5f78', bottom: '#3b3733' },
  { top: '#8c6d46', bottom: '#2d3138' },
  { top: '#9e3e47', bottom: '#2c2c30' },
]
const GUEST_SKINS = ['#f1cbb0', '#e3b089', '#c98a5b', '#a86e46', '#f4d6c0']
const HAIR_COLORS = ['#1d1613', '#3b281c', '#5b3c28', '#2a2220', '#181414']

export function buildRealisticGuest(seed: number): THREE.Group {
  const g = new THREE.Group()
  const outfit = GUEST_OUTFITS[seed % GUEST_OUTFITS.length]!
  const skinCol = GUEST_SKINS[(seed * 3) % GUEST_SKINS.length]!
  const hairCol = HAIR_COLORS[(seed * 5) % HAIR_COLORS.length]!

  const shirt = new THREE.MeshPhysicalMaterial({ color: outfit.top, roughness: 0.78, sheen: 0.35 })
  const pants = new THREE.MeshStandardMaterial({ color: outfit.bottom, roughness: 0.85 })
  const skin = new THREE.MeshStandardMaterial({ color: skinCol, roughness: 0.56 })
  const hair = new THREE.MeshStandardMaterial({ color: hairCol, roughness: 0.82 })
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#241d19', roughness: 0.45 })

  // Hips / pelvis seated on chair cushion
  const hips = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.14, 0.25, 3, 0.06), pants)
  hips.position.set(0, 0.54, -0.02)
  hips.castShadow = true
  g.add(hips)

  // Left & Right bent thighs + calves + shoes resting naturally on the floor
  for (const sx of [-0.095, 0.095]) {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.22, 5, 8), pants)
    thigh.rotation.x = Math.PI / 2
    thigh.position.set(sx, 0.53, 0.12)
    thigh.castShadow = true
    g.add(thigh)

    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.28, 5, 8), pants)
    calf.position.set(sx, 0.27, 0.24)
    calf.castShadow = true
    g.add(calf)

    const shoe = new THREE.Mesh(new RoundedBoxGeometry(0.085, 0.06, 0.16, 2, 0.02), shoeMat)
    shoe.position.set(sx, 0.035, 0.29)
    shoe.castShadow = true
    g.add(shoe)
  }

  // Torso (slightly leaning forward in natural café posture)
  const torsoGroup = new THREE.Group()
  torsoGroup.position.set(0, 0.58, -0.02)
  torsoGroup.rotation.x = 0.07
  g.add(torsoGroup)

  const chest = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.36, 0.2, 3, 0.07), shirt)
  chest.position.y = 0.19
  chest.castShadow = true
  torsoGroup.add(chest)

  // Shoulders
  const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.26, 4, 8), shirt)
  shoulders.rotation.z = Math.PI / 2
  shoulders.position.set(0, 0.34, 0)
  shoulders.castShadow = true
  torsoGroup.add(shoulders)

  // Articulated arms reaching forward gently toward the table
  for (const [idx, sx] of ([-0.19, 0.19] as const).entries()) {
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.18, 4, 8), shirt)
    upper.position.set(sx, 0.22, 0.06)
    upper.rotation.x = -0.58
    upper.rotation.z = sx < 0 ? 0.14 : -0.14
    upper.castShadow = true
    torsoGroup.add(upper)

    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.17, 4, 8), skin)
    fore.position.set(sx * 0.8, 0.16, 0.24)
    fore.rotation.x = Math.PI / 2 - 0.12
    fore.rotation.z = idx === 0 ? -0.35 : 0.35
    fore.castShadow = true
    torsoGroup.add(fore)

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), skin)
    hand.position.set(sx * 0.58, 0.18, 0.33)
    torsoGroup.add(hand)
  }

  // Neck + Sculpted Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.09, 10), skin)
  neck.position.y = 0.41
  torsoGroup.add(neck)

  const headGroup = new THREE.Group()
  headGroup.position.y = 0.52
  headGroup.rotation.y = ((seed % 5) - 2) * 0.14
  torsoGroup.add(headGroup)

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.118, 16, 16), skin)
  head.scale.set(0.94, 1.04, 0.98)
  head.castShadow = true
  headGroup.add(head)

  // Hair variations (0=short crop, 1=bun, 2=bob, 3=wavy)
  const hairStyle = seed % 4
  const crown = new THREE.Mesh(
    new THREE.SphereGeometry(0.124, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hair,
  )
  crown.scale.set(0.95, 1.02, 1.02)
  crown.position.y = 0.018
  crown.rotation.x = -0.18
  headGroup.add(crown)

  if (hairStyle === 1) {
    // Low hair bun
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 10), hair)
    bun.position.set(0, 0.03, -0.125)
    headGroup.add(bun)
  } else if (hairStyle === 2) {
    // Shoulder-length bob
    const backHair = new THREE.Mesh(new RoundedBoxGeometry(0.23, 0.19, 0.11, 3, 0.045), hair)
    backHair.position.set(0, -0.05, -0.075)
    headGroup.add(backHair)
  } else if (hairStyle === 3) {
    // Side-part volume puff
    const puff = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.07, 0.16, 2, 0.03), hair)
    puff.position.set(0.02, 0.115, 0.02)
    headGroup.add(puff)
  }

  return g
}

/* ------------------------------------------------------------------ */
/* Realistic Hospitality Waiter / Runner Avatar                        */
/* ------------------------------------------------------------------ */

export function buildRealisticWaiter(
  shirtColor: string,
  apronColor: string,
  carryingTray: 'food' | 'none' = 'none',
): THREE.Group {
  const g = new THREE.Group()
  const skinMat = new THREE.MeshStandardMaterial({ color: '#e2ae85', roughness: 0.55 })
  const hairMat = new THREE.MeshStandardMaterial({ color: '#1f1713', roughness: 0.85 })
  const shirtMat = new THREE.MeshPhysicalMaterial({ color: shirtColor, roughness: 0.58, sheen: 0.3 })
  const apronMat = new THREE.MeshStandardMaterial({ color: apronColor, roughness: 0.82 })
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#1d1815', roughness: 0.42 })
  const brass = BRASS_MAT()

  // Shoes + Trousers
  for (const sx of [-0.075, 0.075]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.44, 5, 8), apronMat)
    leg.position.set(sx, 0.31, 0)
    leg.castShadow = true
    g.add(leg)
    const shoe = new THREE.Mesh(new RoundedBoxGeometry(0.088, 0.06, 0.16, 2, 0.02), shoeMat)
    shoe.position.set(sx, 0.035, 0.03)
    g.add(shoe)
  }

  // Fitted torso + waist bistro apron + pocket
  const torso = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.42, 0.2, 3, 0.07), shirtMat)
  torso.position.y = 0.78
  torso.castShadow = true
  g.add(torso)

  const apron = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.44, 0.18, 2, 0.03), apronMat)
  apron.position.set(0, 0.62, 0.04)
  g.add(apron)

  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.02), brass)
  tie.position.set(0, 0.84, 0.105)
  g.add(tie)

  // Shoulders & arms
  const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.25, 4, 8), shirtMat)
  shoulders.rotation.z = Math.PI / 2
  shoulders.position.set(0, 0.94, 0)
  g.add(shoulders)

  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.3, 4, 8), shirtMat)
  leftArm.position.set(-0.2, 0.76, 0.04)
  leftArm.rotation.x = -0.18
  leftArm.castShadow = true
  g.add(leftArm)

  // Neck + head + hair
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.09, 10), skinMat)
  neck.position.y = 1.03
  g.add(neck)

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 16), skinMat)
  head.scale.set(0.94, 1.05, 0.98)
  head.position.y = 1.15
  head.castShadow = true
  g.add(head)

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.132, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  )
  hair.position.y = 1.175
  hair.rotation.x = -0.16
  g.add(hair)

  if (carryingTray === 'food') {
    const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.26, 4, 8), shirtMat)
    rightArm.position.set(0.2, 0.9, 0.16)
    rightArm.rotation.x = -1.2
    rightArm.castShadow = true
    g.add(rightArm)

    // Brushed stainless serving tray + domed mirror cloche
    const tray = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.27, 0.032, 24),
      new THREE.MeshStandardMaterial({ color: '#dde3ea', metalness: 0.88, roughness: 0.18 }),
    )
    tray.position.set(0.12, 1.02, 0.36)
    tray.castShadow = true
    g.add(tray)

    const cloche = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#16a34a',
        emissiveIntensity: 0.55,
        metalness: 0.55,
        roughness: 0.18,
      }),
    )
    cloche.position.set(0.12, 1.036, 0.36)
    g.add(cloche)

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), brass)
    knob.position.set(0.12, 1.23, 0.36)
    g.add(knob)
  } else {
    const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.3, 4, 8), shirtMat)
    rightArm.position.set(0.2, 0.76, 0.04)
    rightArm.rotation.x = -0.18
    rightArm.castShadow = true
    g.add(rightArm)
  }

  return g
}

/* ------------------------------------------------------------------ */
/* Realistic Dressed Dining Table (walnut, brass, tableware, QR tent)  */
/* ------------------------------------------------------------------ */

export function buildTableSetting(
  g: THREE.Group,
  opts: {
    topY: number
    shape: 'square' | 'round' | 'booth' | 'rect'
    isSeated: boolean
    state: 'available' | 'occupied' | 'verify' | 'ready' | 'bill'
    primaryColor: string
    lampBoost: number
    isNightOrSunset: boolean
    isNight: boolean
  },
) {
  const { topY, shape, isSeated, state, primaryColor, lampBoost, isNightOrSunset, isNight } = opts
  const brass = BRASS_MAT()
  const porcelain = PORCELAIN_MAT()
  const glass = GLASS_MAT()

  // Woven linen runner
  const runnerLen = shape === 'rect' ? 1.98 : shape === 'booth' ? 1.56 : shape === 'round' ? 1.08 : 1.18
  const runner = new THREE.Mesh(
    new RoundedBoxGeometry(runnerLen, 0.014, 0.3, 2, 0.006),
    new THREE.MeshPhysicalMaterial({
      color: isSeated ? primaryColor : '#cbbca9',
      roughness: 0.94,
      sheen: 0.5,
    }),
  )
  runner.position.y = topY + 0.052
  runner.receiveShadow = true
  g.add(runner)

  // Designer brass cordless tabletop lamp with frosted warm pleated shade
  const lampFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.025, 16), brass)
  lampFoot.position.y = topY + 0.065
  g.add(lampFoot)

  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.16, 10), brass)
  lampStem.position.y = topY + 0.15
  g.add(lampStem)

  const shadeColor = isSeated ? (state === 'bill' ? '#ff99a4' : state === 'ready' ? '#a6f4c5' : '#ffe8b8') : '#fff0cf'
  const shadeEmissive = isSeated ? (state === 'bill' ? '#d12c42' : state === 'ready' ? '#16a34a' : '#ffb84d') : '#ffb84d'
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.092, 0.11, 18),
    new THREE.MeshStandardMaterial({
      color: shadeColor,
      emissive: shadeEmissive,
      emissiveIntensity: Math.max(0.45, lampBoost * 0.95),
      roughness: 0.35,
    }),
  )
  shade.position.y = topY + 0.24
  g.add(shade)

  if (isNightOrSunset) {
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 12),
      new THREE.MeshBasicMaterial({
        color: shadeEmissive,
        transparent: true,
        opacity: isNight ? 0.22 : 0.13,
        depthWrite: false,
      }),
    )
    halo.position.y = topY + 0.22
    g.add(halo)
  }

  // Mini ceramic bud vase with green stem & subtle blossom
  const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 0.09, 12), porcelain)
  vase.position.set(0.18, topY + 0.095, -0.05)
  g.add(vase)
  const bloom = new THREE.Mesh(
    new THREE.SphereGeometry(0.034, 8, 8),
    new THREE.MeshStandardMaterial({ color: '#e8a09a', roughness: 0.6 }),
  )
  bloom.position.set(0.18, topY + 0.165, -0.05)
  g.add(bloom)

  // Standing brass-trimmed QR table tent
  const tent = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.165, 0.016),
    new THREE.MeshStandardMaterial({ map: getQrTentTexture(), roughness: 0.4 }),
  )
  tent.position.set(-0.22, topY + 0.125, -0.06)
  tent.rotation.set(-0.14, 0.24, 0)
  tent.castShadow = true
  g.add(tent)

  // Place settings: porcelain plate + folded napkin + silver fork/knife + glass
  const settingCoords: Array<[number, number]> =
    shape === 'rect'
      ? [[-0.58, 0.3], [0.58, 0.3], [-0.58, -0.3], [0.58, -0.3]]
      : [[-0.32, 0.3], [0.32, -0.3]]

  const cutleryMat = new THREE.MeshStandardMaterial({ color: '#d4dae0', metalness: 0.9, roughness: 0.18 })
  for (const [px, pz] of settingCoords) {
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.105, 0.022, 20), porcelain)
    plate.position.set(px, topY + 0.06, pz)
    plate.receiveShadow = true
    g.add(plate)

    // Cutlery flanking plate
    for (const dx of [-0.165, 0.165]) {
      const piece = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.008, 0.15), cutleryMat)
      piece.position.set(px + dx, topY + 0.056, pz)
      g.add(piece)
    }

    // Translucent water/wine glass
    const gX = px + (px > 0 ? -0.14 : 0.14)
    const gZ = pz + (pz > 0 ? -0.14 : 0.14)
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.025, 0.11, 12), glass)
    cup.position.set(gX, topY + 0.105, gZ)
    g.add(cup)

    if (isSeated) {
      // Plated warm dish when occupied/ready
      const dish = new THREE.Mesh(
        new THREE.SphereGeometry(0.078, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({
          color: state === 'ready' ? '#2e8b57' : '#d96b43',
          roughness: 0.45,
        }),
      )
      dish.position.set(px, topY + 0.07, pz)
      g.add(dish)
    } else {
      // Neatly folded cream cloth napkin
      const nap = new THREE.Mesh(
        new RoundedBoxGeometry(0.13, 0.018, 0.095, 2, 0.006),
        new THREE.MeshStandardMaterial({ color: '#ece3d5', roughness: 0.9 }),
      )
      nap.position.set(px, topY + 0.075, pz)
      g.add(nap)
    }
  }
}

/* ------------------------------------------------------------------ */
/* Realistic Architectural Decor Props (Espresso Bar, Guitar Stage…)   */
/* ------------------------------------------------------------------ */

export function buildRealisticProp(
  prop: FloorProp,
  primaryColor: string,
  isSelected: boolean,
  glow: number,
  isNight: boolean,
): { group: THREE.Group; animate?: (t: number) => void } {
  const g = new THREE.Group()
  g.userData = { entityType: 'prop', id: prop.id }
  let animate: ((t: number) => void) | undefined

  const brass = BRASS_MAT()
  const walnut = new THREE.MeshStandardMaterial({ map: getWalnutTexture(), roughness: 0.48 })
  const marble = new THREE.MeshPhysicalMaterial({
    color: '#f2ece3',
    roughness: 0.2,
    clearcoat: 0.6,
    clearcoatRoughness: 0.16,
  })

  if (prop.kind === 'tree') {
    // Stone base ring
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.6, 0.16, 14),
      new THREE.MeshStandardMaterial({ color: '#b9b0a4', roughness: 0.88 }),
    )
    ring.position.y = 0.08
    ring.receiveShadow = true
    g.add(ring)

    // Slightly curved organic trunk + diverging branches
    const bark = new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.92 })
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.2, 1.45, 10), bark)
    trunk.position.y = 0.72
    trunk.rotation.z = 0.04
    trunk.castShadow = true
    g.add(trunk)

    for (const [rx, rz, ox, oz] of [
      [0.45, -0.35, -0.18, 0.1],
      [-0.38, 0.42, 0.16, -0.12],
    ]) {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.08, 0.8, 8), bark)
      br.position.set(ox!, 1.38, oz!)
      br.rotation.set(rx!, 0, rz!)
      br.castShadow = true
      g.add(br)
    }

    // Layered multi-tone botanical leaf canopy
    const foliage = new THREE.Group()
    foliage.position.y = 1.85
    const greens = ['#336c35', '#428441', '#549b4f', '#6cb35d', '#3b793b']
    const puffs: Array<[number, number, number, number]> = [
      [0, 0.35, 0, 0.78],
      [-0.56, 0.02, 0.28, 0.56],
      [0.54, 0.08, -0.22, 0.58],
      [0.08, -0.05, -0.52, 0.5],
      [-0.18, 0.1, 0.56, 0.48],
      [0.36, 0.25, 0.3, 0.44],
    ]
    puffs.forEach(([px, py, pz, r], i) => {
      const m = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r, 1),
        new THREE.MeshStandardMaterial({ color: greens[i % greens.length], roughness: 0.82 }),
      )
      m.position.set(px, py, pz)
      m.scale.set(1.08, 0.84, 1.04)
      m.castShadow = true
      foliage.add(m)
    })
    g.add(foliage)
    animate = (t) => {
      foliage.rotation.z = Math.sin(t * 0.9 + prop.x) * 0.028
      foliage.rotation.x = Math.cos(t * 0.7 + prop.y) * 0.018
    }
  } else if (prop.kind === 'fountain') {
    const stone = new THREE.MeshStandardMaterial({ color: '#ddd5c9', roughness: 0.72 })
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: '#28a9c4',
      emissive: '#0e6175',
      emissiveIntensity: isNight ? 0.55 : 0.22,
      roughness: 0.08,
      clearcoat: 1,
      transparent: true,
      opacity: 0.88,
    })
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.42, 0.44, 12), stone)
    basin.position.y = 0.22
    basin.castShadow = true
    basin.receiveShadow = true
    g.add(basin)

    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.09, 10, 24), stone)
    rim.rotation.x = Math.PI / 2
    rim.position.y = 0.44
    g.add(rim)

    const water = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.36, 0.36, 28), waterMat)
    water.position.y = 0.26
    g.add(water)

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.98, 16), stone)
    pedestal.position.y = 0.72
    pedestal.castShadow = true
    g.add(pedestal)

    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.3, 0.2, 20), stone)
    bowl.position.y = 1.18
    bowl.castShadow = true
    g.add(bowl)

    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.28, 12), brass)
    nozzle.position.y = 1.36
    g.add(nozzle)

    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.54, 32),
      new THREE.MeshBasicMaterial({ color: '#e8fcff', transparent: true, opacity: 0.7, side: THREE.DoubleSide }),
    )
    ripple.rotation.x = -Math.PI / 2
    ripple.position.y = 0.455
    g.add(ripple)

    const jet = new THREE.Mesh(
      new THREE.ConeGeometry(0.17, 0.62, 12),
      new THREE.MeshBasicMaterial({ color: '#ddf8ff', transparent: true, opacity: 0.72 }),
    )
    jet.position.y = 1.72
    g.add(jet)

    animate = (t) => {
      const s = 0.65 + ((t * 0.65) % 1) * 1.25
      ripple.scale.set(s, s, 1)
      ;(ripple.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.75 - ((t * 0.65) % 1) * 0.8)
      jet.scale.y = 0.88 + Math.sin(t * 7.5) * 0.16
    }
  } else if (prop.kind === 'pond') {
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(2.15, 2.15, 0.08, 36),
      new THREE.MeshPhysicalMaterial({
        color: '#209bb5',
        emissive: '#094e5f',
        emissiveIntensity: isNight ? 0.5 : 0.18,
        roughness: 0.08,
        clearcoat: 1,
        transparent: true,
        opacity: 0.88,
      }),
    )
    water.scale.set(1.38, 1, 0.86)
    water.position.y = 0.04
    water.receiveShadow = true
    g.add(water)

    const rockMat = new THREE.MeshStandardMaterial({ color: '#8f887f', roughness: 0.92 })
    const rand = seededRand(88)
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2 + rand() * 0.14, 1), rockMat)
      rock.position.set(Math.cos(a) * 2.86, 0.12, Math.sin(a) * 1.76)
      rock.scale.set(1.2, 0.65, 1)
      rock.castShadow = true
      g.add(rock)
    }

    // Floating lily pads + pink lotus blossoms
    const lilyMat = new THREE.MeshStandardMaterial({ color: '#458f4b', roughness: 0.68 })
    const lilies: THREE.Mesh[] = []
    for (const [lx, lz, hasLotus] of [[-0.9, 0.42, true], [0.95, -0.35, true], [0.18, 0.68, false]] as const) {
      const lily = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.028, 16, 1, false, 0, Math.PI * 1.85), lilyMat)
      lily.position.set(lx, 0.09, lz)
      g.add(lily)
      lilies.push(lily)
      if (hasLotus) {
        const lotus = new THREE.Mesh(
          new THREE.ConeGeometry(0.085, 0.09, 7),
          new THREE.MeshStandardMaterial({ color: '#f3a4b5', roughness: 0.5 }),
        )
        lotus.rotation.x = Math.PI
        lotus.position.set(lx, 0.14, lz)
        g.add(lotus)
      }
    }

    // Two animated swimming koi fish!
    const koiList: THREE.Mesh[] = []
    for (const [kc, rad] of [['#ea580c', 0.9], ['#f8fafc', 1.25]] as const) {
      const fish = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.045, 0.14, 4, 8),
        new THREE.MeshStandardMaterial({ color: kc, roughness: 0.35 }),
      )
      fish.rotation.z = Math.PI / 2
      fish.position.set(rad, 0.065, 0)
      g.add(fish)
      koiList.push(fish)
    }

    animate = (t) => {
      lilies.forEach((l, i) => {
        l.position.y = 0.09 + Math.sin(t * 1.6 + i) * 0.012
      })
      koiList.forEach((fish, i) => {
        const ang = t * (0.45 + i * 0.14) + i * Math.PI
        const rx = i === 0 ? 1.05 : 1.45
        const rz = i === 0 ? 0.62 : 0.85
        fish.position.set(Math.cos(ang) * rx, 0.062, Math.sin(ang) * rz)
        fish.rotation.y = -ang
      })
    }
  } else if (prop.kind === 'bridge') {
    const teak = new THREE.MeshStandardMaterial({ map: getWalnutTexture(), color: '#a87449', roughness: 0.7 })
    const rail = new THREE.MeshStandardMaterial({ color: '#5c3820', roughness: 0.6 })
    for (let i = -4; i <= 4; i += 1) {
      const y = 0.15 + Math.cos((i / 4.8) * (Math.PI / 2)) * 0.42
      const plank = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.08, 1.56, 2, 0.015), teak)
      plank.position.set(i * 0.36, y, 0)
      plank.castShadow = true
      plank.receiveShadow = true
      g.add(plank)
    }
    for (const sz of [-0.74, 0.74]) {
      for (const px of [-1.4, 0, 1.4]) {
        const postY = 0.15 + Math.cos((px / 1.7) * (Math.PI / 2)) * 0.42
        const post = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.82, 0.11, 2, 0.015), rail)
        post.position.set(px, postY + 0.38, sz)
        post.castShadow = true
        g.add(post)
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), brass)
        cap.position.set(px, postY + 0.81, sz)
        g.add(cap)
      }
      const hand = new THREE.Mesh(new RoundedBoxGeometry(3.05, 0.09, 0.11, 2, 0.02), rail)
      hand.position.set(0, 1.16, sz)
      hand.castShadow = true
      g.add(hand)
    }
  } else if (prop.kind === 'planter') {
    const box = new THREE.Mesh(
      new RoundedBoxGeometry(1.65, 0.52, 0.64, 3, 0.04),
      new THREE.MeshStandardMaterial({ color: '#b86848', roughness: 0.82 }),
    )
    box.position.y = 0.26
    box.castShadow = true
    g.add(box)
    const soil = new THREE.Mesh(
      new THREE.BoxGeometry(1.52, 0.06, 0.52),
      new THREE.MeshStandardMaterial({ color: '#3b2b22', roughness: 1 }),
    )
    soil.position.y = 0.51
    g.add(soil)
    for (const sx of [-0.48, 0, 0.48]) {
      const bush = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.32, 1),
        new THREE.MeshStandardMaterial({ color: '#3f7e41', roughness: 0.78 }),
      )
      bush.position.set(sx, 0.68, 0)
      bush.scale.set(1.05, 0.9, 1)
      bush.castShadow = true
      g.add(bush)
    }
    for (const fx of [-0.25, 0.25]) {
      const bloom = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 8, 8),
        new THREE.MeshStandardMaterial({ color: primaryColor, roughness: 0.5 }),
      )
      bloom.position.set(fx, 0.92, 0.08)
      g.add(bloom)
    }
  } else if (prop.kind === 'sofa') {
    const velvet = new THREE.MeshPhysicalMaterial({
      color: '#a96250',
      roughness: 0.86,
      sheen: 0.85,
      sheenColor: new THREE.Color('#ffd6c4'),
    })
    const base = new THREE.Mesh(new RoundedBoxGeometry(2.3, 0.22, 0.94, 3, 0.04), walnut)
    base.position.set(0, 0.14, 0)
    base.castShadow = true
    g.add(base)

    // Three plush seat cushions
    for (const sx of [-0.72, 0, 0.72]) {
      const cushion = new THREE.Mesh(new RoundedBoxGeometry(0.69, 0.18, 0.82, 3, 0.05), velvet)
      cushion.position.set(sx, 0.34, 0.02)
      cushion.castShadow = true
      g.add(cushion)
    }
    const back = new THREE.Mesh(new RoundedBoxGeometry(2.26, 0.6, 0.26, 3, 0.06), velvet)
    back.position.set(0, 0.58, -0.38)
    back.castShadow = true
    g.add(back)

    // Rounded armrests
    for (const sx of [-1.08, 1.08]) {
      const arm = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.44, 0.9, 3, 0.06), velvet)
      arm.position.set(sx, 0.4, -0.02)
      arm.castShadow = true
      g.add(arm)
    }

    // Accent throw pillows
    const pillowMat = new THREE.MeshPhysicalMaterial({ color: '#e8d8c2', roughness: 0.88, sheen: 0.6 })
    for (const [px, rot] of [[-0.82, 0.32], [0.82, -0.32]] as const) {
      const p = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.26, 0.09, 2, 0.03), pillowMat)
      p.position.set(px, 0.52, -0.18)
      p.rotation.z = rot
      g.add(p)
    }

    // Marble-top brass coffee table with ceramic cup
    const coffeeTop = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 24), marble)
    coffeeTop.position.set(0, 0.36, 0.96)
    coffeeTop.castShadow = true
    g.add(coffeeTop)
    const coffeeRim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.018, 8, 24), brass)
    coffeeRim.rotation.x = Math.PI / 2
    coffeeRim.position.set(0, 0.36, 0.96)
    g.add(coffeeRim)
    const coffeeLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.22, 0.34, 14), brass)
    coffeeLeg.position.set(0, 0.17, 0.96)
    g.add(coffeeLeg)
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.07, 10), PORCELAIN_MAT())
    mug.position.set(0.14, 0.42, 0.92)
    g.add(mug)
  } else if (prop.kind === 'bar') {
    // Fluted dark walnut bar counter with marble top & brass footrail
    const counter = new THREE.Mesh(new RoundedBoxGeometry(3.6, 1.05, 0.98, 3, 0.03), walnut)
    counter.position.y = 0.525
    counter.castShadow = true
    counter.receiveShadow = true
    g.add(counter)

    // Vertical fluted walnut slats across front facade
    const slatMat = new THREE.MeshStandardMaterial({ color: '#462a19', roughness: 0.58 })
    for (let x = -1.6; x <= 1.6; x += 0.22) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.94, 0.04), slatMat)
      slat.position.set(x, 0.5, 0.495)
      g.add(slat)
    }

    const top = new THREE.Mesh(new RoundedBoxGeometry(3.76, 0.09, 1.15, 3, 0.025), marble)
    top.position.y = 1.08
    top.castShadow = true
    g.add(top)

    const footRail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 3.3, 10), brass)
    footRail.rotation.z = Math.PI / 2
    footRail.position.set(0, 0.22, 0.58)
    g.add(footRail)

    // Commercial chrome espresso machine on the counter!
    const steel = new THREE.MeshStandardMaterial({ color: '#dce2e8', metalness: 0.9, roughness: 0.2 })
    const espBody = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.42, 0.44, 2, 0.03), steel)
    espBody.position.set(-0.95, 1.33, 0.05)
    espBody.castShadow = true
    g.add(espBody)
    const espBase = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.05, 0.16), DARK_IRON_MAT())
    espBase.position.set(-0.95, 1.15, 0.25)
    g.add(espBase)

    // Glowing backlit bottle shelf + colorful glass bottles
    const backWall = new THREE.Mesh(
      new RoundedBoxGeometry(3.1, 1.05, 0.2, 2, 0.02),
      new THREE.MeshStandardMaterial({
        color: '#2c1c16',
        emissive: primaryColor,
        emissiveIntensity: 0.25 + glow * 0.45,
        roughness: 0.5,
      }),
    )
    backWall.position.set(0, 1.56, -0.56)
    g.add(backWall)

    const bottleColors = ['#d97706', '#059669', '#dc2626', '#1e40af', '#ca8a04', '#7c2d12', '#0f766e']
    for (let i = 0; i < 9; i += 1) {
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.048, 0.052, 0.34, 8),
        new THREE.MeshPhysicalMaterial({
          color: bottleColors[i % bottleColors.length],
          roughness: 0.12,
          clearcoat: 1,
          transparent: true,
          opacity: 0.88,
        }),
      )
      bottle.position.set(-1.15 + i * 0.28, 1.36, -0.44)
      g.add(bottle)
    }

    // Upholstered brass bar stools
    for (const sx of [-1.1, 0, 1.1]) {
      const seat = new THREE.Mesh(
        new THREE.CylinderGeometry(0.21, 0.2, 0.08, 18),
        new THREE.MeshPhysicalMaterial({ color: '#6b3e2e', roughness: 0.72, sheen: 0.5 }),
      )
      seat.position.set(sx, 0.72, 0.92)
      seat.castShadow = true
      g.add(seat)
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.68, 10), brass)
      pole.position.set(sx, 0.34, 0.92)
      g.add(pole)
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.03, 16), DARK_IRON_MAT())
      base.position.set(sx, 0.02, 0.92)
      g.add(base)
    }
  } else if (prop.kind === 'stage') {
    const plat = new THREE.Mesh(new RoundedBoxGeometry(3.7, 0.36, 2.3, 3, 0.03), walnut)
    plat.position.y = 0.18
    plat.castShadow = true
    plat.receiveShadow = true
    g.add(plat)

    const edgeLight = new THREE.Mesh(
      new THREE.BoxGeometry(3.72, 0.07, 0.08),
      new THREE.MeshStandardMaterial({ color: '#ffd085', emissive: '#ffaa44', emissiveIntensity: 0.65 + glow * 0.6 }),
    )
    edgeLight.position.set(0, 0.35, 1.14)
    g.add(edgeLight)

    // Vintage brass microphone on stand
    const micBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.03, 14), DARK_IRON_MAT())
    micBase.position.set(0, 0.38, 0.3)
    g.add(micBase)
    const micPole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 1.32, 8), brass)
    micPole.position.set(0, 1.04, 0.3)
    g.add(micPole)
    const micHead = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), new THREE.MeshStandardMaterial({ color: '#c4cad2', metalness: 0.9, roughness: 0.22 }))
    micHead.position.set(0, 1.72, 0.3)
    g.add(micHead)

    // Acoustic guitar resting on stand
    const guitarBody = new THREE.Mesh(
      new RoundedBoxGeometry(0.32, 0.42, 0.1, 3, 0.045),
      new THREE.MeshStandardMaterial({ color: '#b56e35', roughness: 0.4 }),
    )
    guitarBody.position.set(-0.95, 0.62, -0.25)
    guitarBody.rotation.set(-0.18, 0.25, 0.08)
    guitarBody.castShadow = true
    g.add(guitarBody)
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.48, 0.03), walnut)
    neck.position.set(-0.92, 1.02, -0.3)
    neck.rotation.set(-0.18, 0.25, 0.08)
    g.add(neck)

    // Compact stage monitor speaker
    const monitor = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.28, 0.36, 2, 0.025), DARK_IRON_MAT())
    monitor.position.set(1.05, 0.48, 0.55)
    monitor.rotation.x = -0.35
    monitor.castShadow = true
    g.add(monitor)
  } else if (prop.kind === 'pillar') {
    const plaster = new THREE.MeshStandardMaterial({ color: '#eae2d6', roughness: 0.68 })
    const plinth = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.22, 0.84, 2, 0.02), plaster)
    plinth.position.y = 0.11
    plinth.castShadow = true
    g.add(plinth)
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 2.48, 24), plaster)
    col.position.y = 1.44
    col.castShadow = true
    g.add(col)
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.032, 10, 24), brass)
    collar.rotation.x = Math.PI / 2
    collar.position.y = 2.5
    g.add(collar)
    const cap = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.18, 0.92, 2, 0.02), plaster)
    cap.position.y = 2.7
    g.add(cap)
  } else if (prop.kind === 'arch') {
    const plaster = new THREE.MeshStandardMaterial({ color: '#f3ece2', roughness: 0.62 })
    const banner = new THREE.MeshStandardMaterial({
      color: primaryColor,
      emissive: primaryColor,
      emissiveIntensity: 0.18 + glow * 0.28,
      roughness: 0.42,
    })
    for (const sx of [-1.25, 1.25]) {
      const p = new THREE.Mesh(new RoundedBoxGeometry(0.38, 2.5, 0.4, 2, 0.03), plaster)
      p.position.set(sx, 1.25, 0)
      p.castShadow = true
      g.add(p)
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.44), brass)
      trim.position.set(sx, 0.22, 0)
      g.add(trim)
    }
    const beam = new THREE.Mesh(new RoundedBoxGeometry(3.05, 0.44, 0.46, 2, 0.04), banner)
    beam.position.set(0, 2.6, 0)
    beam.castShadow = true
    g.add(beam)
  }

  if (isSelected) {
    const selRing = new THREE.Mesh(
      new THREE.RingGeometry(1.12, 1.3, 36),
      new THREE.MeshBasicMaterial({ color: primaryColor, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    )
    selRing.rotation.x = -Math.PI / 2
    selRing.position.y = 0.04
    g.add(selRing)
  }

  g.traverse((obj) => {
    obj.userData = { entityType: 'prop', id: prop.id }
  })
  return { group: g, animate }
}
