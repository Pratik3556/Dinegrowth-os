'use client'

import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {
  buildRealisticChair,
  buildRealisticGuest,
  buildRealisticProp,
  buildRealisticWaiter,
  buildTableSetting,
  createFloorPbrTextures,
  getWalnutTexture,
} from '@/lib/floor-3d-assets'
import type { FloorMaterial, FloorProp, FloorPropKind } from '@/lib/floor-scene'
import { getFloorMaterial } from '@/lib/floor-scene'
import type { ActiveTableSessionView, OrderWithItems } from '@/lib/services/orders'
import { formatInr } from '@/lib/format'
import { cn } from '@/lib/utils'

export type CanvasServiceRequest = {
  id: string
  tableLabel: string
  type: string
  note: string | null
  createdAt: string
}

export type CanvasTable = {
  id: string
  label: string
  zone: string
  seats: number
  qrCode: string
  layoutX: number | null
  layoutY: number | null
  shape: 'square' | 'round' | 'booth' | 'rect'
  qrMode?: 'ordering' | 'payment' | 'review'
  qrSource?: 'active_session' | 'bill_attended' | 'post_payment_window' | 'manual_override' | 'default'
  qrReviewSecondsLeft?: number
}

export type CanvasTableState = 'available' | 'occupied' | 'verify' | 'ready' | 'bill'
export type TimeOfDayMode = 'auto' | 'day' | 'sunset' | 'night'
export type ResolvedSky = 'day' | 'sunset' | 'night'

export function resolveIstSky(mode: TimeOfDayMode): ResolvedSky {
  if (mode !== 'auto') return mode
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000)
  const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes()
  if (mins >= 6 * 60 && mins < 16 * 60 + 30) return 'day'
  if (mins >= 16 * 60 + 30 && mins < 19 * 60 + 15) return 'sunset'
  return 'night'
}

const SKY_THEMES: Record<
  ResolvedSky,
  {
    bg: string
    fog: string
    surround: string
    hemiTop: string
    hemiBottom: string
    hemiInt: number
    sunColor: string
    sunInt: number
    sunPos: [number, number, number]
    fillColor: string
    fillInt: number
    lanternGlow: number
    lampGlow: number
  }
> = {
  day: {
    bg: '#b9daf2',
    fog: '#cfe3f2',
    surround: '#5a7352',
    hemiTop: '#fffdf7',
    hemiBottom: '#4b5a46',
    hemiInt: 1.05,
    sunColor: '#fff4dc',
    sunInt: 1.6,
    sunPos: [18, 22, 16],
    fillColor: '#b7ddff',
    fillInt: 0.48,
    lanternGlow: 0.35,
    lampGlow: 0.25,
  },
  sunset: {
    bg: '#e8a882',
    fog: '#dfa285',
    surround: '#5e5045',
    hemiTop: '#ffd9b0',
    hemiBottom: '#4a3538',
    hemiInt: 0.95,
    sunColor: '#ff9654',
    sunInt: 1.5,
    sunPos: [-22, 10, -14],
    fillColor: '#c286b8',
    fillInt: 0.46,
    lanternGlow: 1.35,
    lampGlow: 1.15,
  },
  night: {
    bg: '#0f182c',
    fog: '#142038',
    surround: '#16211e',
    hemiTop: '#8aa4df',
    hemiBottom: '#262129',
    hemiInt: 0.95,
    sunColor: '#c9daff',
    sunInt: 0.78,
    sunPos: [-12, 16, -22],
    fillColor: '#f5b971',
    fillInt: 0.46,
    lanternGlow: 2.35,
    lampGlow: 2.15,
  },
}

const WORLD_W = 24
const WORLD_D = 18

function toWorldX(lx: number): number {
  return (lx / 1000 - 0.5) * WORLD_W
}
function toWorldZ(ly: number): number {
  return (ly / 1000 - 0.5) * WORLD_D
}
function toLayoutX(wx: number): number {
  return Math.max(60, Math.min(940, Math.round(((wx / WORLD_W + 0.5) * 1000) / 10) * 10))
}
function toLayoutY(wz: number): number {
  return Math.max(60, Math.min(940, Math.round(((wz / WORLD_D + 0.5) * 1000) / 10) * 10))
}

function makeFloorTexture(material: FloorMaterial): THREE.CanvasTexture {
  const mat = getFloorMaterial(material)
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = mat.color
  ctx.fillRect(0, 0, 512, 512)
  ctx.strokeStyle = mat.grid
  ctx.lineWidth = 2

  if (material === 'wood' || material === 'deck') {
    const plankH = material === 'deck' ? 42 : 32
    for (let y = 0; y < 512; y += plankH) {
      ctx.fillStyle = y % (plankH * 2) === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)'
      ctx.fillRect(0, y, 512, plankH)
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(512, y)
      ctx.stroke()
    }
    for (let x = 0; x < 512; x += 128) {
      ctx.strokeStyle = 'rgba(0,0,0,0.08)'
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, 512)
      ctx.stroke()
    }
  } else if (material === 'grass') {
    for (let i = 0; i < 650; i++) {
      const rx = (i * 73) % 512
      const ry = (i * 137) % 512
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(28,60,18,0.1)'
      ctx.fillRect(rx, ry, 10, 4)
    }
  } else {
    const step = material === 'marble' ? 128 : 64
    for (let y = 0; y < 512; y += step) {
      for (let x = 0; x < 512; x += step) {
        if (((x + y) / step) % 2 === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.14)'
          ctx.fillRect(x, y, step, step)
        }
        ctx.strokeRect(x, y, step, step)
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(3, 2.5)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function buildChairMesh(cushionColor: string, woodColor: string): THREE.Group {
  const g = new THREE.Group()
  const wood = new THREE.MeshStandardMaterial({ color: woodColor, roughness: 0.7 })
  const cushion = new THREE.MeshStandardMaterial({ color: cushionColor, roughness: 0.65 })
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.44), cushion)
  seat.position.y = 0.42
  seat.castShadow = true
  seat.receiveShadow = true
  g.add(seat)
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.07), cushion)
  back.position.set(0, 0.62, -0.19)
  back.castShadow = true
  g.add(back)
  for (const [lx, lz] of [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.42, 6), wood)
    leg.position.set(lx!, 0.21, lz!)
    leg.castShadow = true
    g.add(leg)
  }
  return g
}

const GUEST_SHIRTS = ['#3b82f6', '#e07a5f', '#7a5195', '#2a9d8f', '#d97706', '#e11d48']
const GUEST_SKINS = ['#f2cbb0', '#e0ac84', '#c68652', '#f5d5be']

function buildSeatedPerson(seed: number): THREE.Group {
  const g = new THREE.Group()
  const shirt = new THREE.MeshStandardMaterial({ color: GUEST_SHIRTS[seed % GUEST_SHIRTS.length], roughness: 0.7 })
  const skin = new THREE.MeshStandardMaterial({ color: GUEST_SKINS[seed % GUEST_SKINS.length], roughness: 0.65 })
  const hair = new THREE.MeshStandardMaterial({ color: seed % 2 === 0 ? '#2b1e16' : '#4a3222', roughness: 0.85 })

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.22, 6, 10), shirt)
  torso.position.y = 0.72
  torso.castShadow = true
  g.add(torso)

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 12), skin)
  head.position.y = 1.08
  head.castShadow = true
  g.add(head)

  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hair)
  cap.position.y = 1.11
  g.add(cap)

  return g
}

function buildTableGroup(
  table: CanvasTable,
  state: CanvasTableState,
  primaryColor: string,
  isSelected: boolean,
  sky: ResolvedSky,
  idxSeed: number,
): { group: THREE.Group; animate?: (t: number) => void; beaconMesh?: THREE.Mesh } {
  const g = new THREE.Group()
  g.userData = { entityType: 'table', id: table.id }
  const lampBoost = SKY_THEMES[sky].lampGlow

  const stateColor =
    state === 'bill'
      ? '#d12c42'
      : state === 'ready'
        ? '#16a34a'
        : state === 'verify'
          ? '#d97706'
          : state === 'occupied'
            ? primaryColor
            : '#4d9b6f'

  const isSeated = state !== 'available'

  // Floor status glow ring
  const ringRadius = table.shape === 'rect' ? 1.48 : table.shape === 'booth' ? 1.28 : 1.18
  const ringMesh = new THREE.Mesh(
    new THREE.RingGeometry(ringRadius * 0.82, ringRadius, 36),
    new THREE.MeshBasicMaterial({
      color: isSelected ? primaryColor : stateColor,
      transparent: true,
      opacity: isSelected ? 0.92 : state === 'available' ? 0.34 : 0.72,
      side: THREE.DoubleSide,
    }),
  )
  ringMesh.rotation.x = -Math.PI / 2
  ringMesh.position.y = 0.025
  g.add(ringMesh)

  const woodDark = '#4e3322'
  const tabletopMat = new THREE.MeshPhysicalMaterial(
    table.shape === 'round'
      ? {
          map: getWalnutTexture(),
          color: isSeated ? '#d9bfa2' : '#c6ab8e',
          roughness: 0.34,
          clearcoat: 0.45,
          clearcoatRoughness: 0.25,
        }
      : {
          color: isSeated ? '#fdf8f0' : '#f2ebe0',
          roughness: 0.24,
          clearcoat: 0.52,
          clearcoatRoughness: 0.2,
        },
  )
  const baseMat = new THREE.MeshStandardMaterial({ color: '#2f2926', roughness: 0.42, metalness: 0.62 })
  const brassMat = new THREE.MeshStandardMaterial({ color: '#c7a25a', roughness: 0.26, metalness: 0.85 })

  const topY = 0.78
  const topGeo =
    table.shape === 'round'
      ? new THREE.CylinderGeometry(0.78, 0.76, 0.085, 36)
      : table.shape === 'rect'
        ? new RoundedBoxGeometry(2.08, 0.085, 1.08, 3, 0.025)
        : table.shape === 'booth'
          ? new RoundedBoxGeometry(1.68, 0.085, 0.98, 3, 0.025)
          : new RoundedBoxGeometry(1.28, 0.085, 1.28, 3, 0.025)

  const top = new THREE.Mesh(topGeo, tabletopMat)
  top.position.y = topY
  top.castShadow = true
  top.receiveShadow = true
  g.add(top)

  const rim = new THREE.Mesh(
    table.shape === 'round'
      ? new THREE.CylinderGeometry(0.8, 0.8, 0.032, 36)
      : table.shape === 'rect'
        ? new RoundedBoxGeometry(2.12, 0.032, 1.12, 2, 0.015)
        : table.shape === 'booth'
          ? new RoundedBoxGeometry(1.72, 0.032, 1.02, 2, 0.015)
          : new RoundedBoxGeometry(1.32, 0.032, 1.32, 2, 0.015),
    new THREE.MeshStandardMaterial({
      color: state === 'available' ? '#c7a25a' : stateColor,
      roughness: state === 'available' ? 0.28 : 0.38,
      metalness: state === 'available' ? 0.78 : 0.2,
    }),
  )
  rim.position.y = topY - 0.042
  g.add(rim)

  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.145, 0.72, 20), baseMat)
  ped.position.y = 0.36
  ped.castShadow = true
  g.add(ped)
  const brassCollar = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.016, 10, 20), brassMat)
  brassCollar.rotation.x = Math.PI / 2
  brassCollar.position.y = 0.72
  g.add(brassCollar)
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.48, 0.055, 28), baseMat)
  foot.position.y = 0.028
  foot.receiveShadow = true
  g.add(foot)

  // Realistic linen runner, brass cordless lamp, bud vase, QR tent, plates, cutlery & glasses
  buildTableSetting(g, {
    topY,
    shape: table.shape,
    isSeated,
    state,
    primaryColor,
    lampBoost,
    isNightOrSunset: sky !== 'day',
    isNight: sky === 'night',
  })

  // Build chairs & seated animated 3D guests when table is reserved/occupied!
  const chairTint = isSeated ? stateColor : '#a99582'
  const seatTransforms: Array<[number, number, number]> = []
  if (table.shape === 'round') {
    const count = Math.max(2, Math.min(6, table.seats))
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2
      seatTransforms.push([Math.cos(ang) * 0.98, Math.sin(ang) * 0.98, -ang - Math.PI / 2])
    }
  } else if (table.shape === 'booth') {
    const benchMat = new THREE.MeshStandardMaterial({ color: isSeated ? primaryColor : '#7a5f50', roughness: 0.75 })
    const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.42, 0.52), benchMat)
    benchSeat.position.set(0, 0.21, -0.78)
    benchSeat.castShadow = true
    g.add(benchSeat)
    const benchBack = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.9, 0.18), benchMat)
    benchBack.position.set(0, 0.56, -0.98)
    benchBack.castShadow = true
    g.add(benchBack)
    seatTransforms.push([-0.46, 0.78, Math.PI], [0.46, 0.78, Math.PI])
  } else if (table.shape === 'rect') {
    for (const sx of [-0.58, 0, 0.58]) {
      seatTransforms.push([sx, -0.76, 0], [sx, 0.76, Math.PI])
    }
  } else {
    const all: Array<[number, number, number]> = [
      [0, -0.82, 0],
      [0, 0.82, Math.PI],
      [-0.82, 0, Math.PI / 2],
      [0.82, 0, -Math.PI / 2],
    ]
    seatTransforms.push(...all.slice(0, Math.max(2, Math.min(4, table.seats))))
  }

  const guestsGroup: THREE.Group[] = []
  seatTransforms.forEach(([cx, cz, ry], i) => {
    const ch = buildRealisticChair(chairTint, woodDark)
    ch.position.set(cx, 0, cz)
    ch.rotation.y = ry
    g.add(ch)

    // Populate realistic articulated guests seated naturally at the table!
    if (isSeated && i < Math.max(2, Math.min(seatTransforms.length, table.seats))) {
      const person = buildRealisticGuest(idxSeed + i)
      person.position.set(cx * 0.94, 0, cz * 0.94)
      person.rotation.y = ry
      g.add(person)
      guestsGroup.push(person)
    }
  })

  if (table.shape === 'booth' && isSeated) {
    const boothGuest = buildRealisticGuest(idxSeed + 5)
    boothGuest.position.set(0, 0, -0.74)
    g.add(boothGuest)
    guestsGroup.push(boothGuest)
  }

  let beaconMesh: THREE.Mesh | undefined
  if (state === 'ready' || state === 'bill' || state === 'verify') {
    beaconMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.15, 32),
      new THREE.MeshBasicMaterial({ color: stateColor, transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
    )
    beaconMesh.rotation.x = -Math.PI / 2
    beaconMesh.position.y = 0.04
    g.add(beaconMesh)
  }

  const animate =
    guestsGroup.length > 0
      ? (t: number) => {
          guestsGroup.forEach((p, gi) => {
            p.position.y = Math.sin(t * 1.9 + gi * 1.4 + idxSeed) * 0.022
          })
        }
      : undefined

  return { group: g, animate, beaconMesh }
}

function buildPropGroup(
  prop: FloorProp,
  primaryColor: string,
  isSelected: boolean,
  sky: ResolvedSky,
): { group: THREE.Group; animate?: (t: number) => void } {
  const g = new THREE.Group()
  g.userData = { entityType: 'prop', id: prop.id }
  let animate: ((t: number) => void) | undefined
  const glow = SKY_THEMES[sky].lanternGlow

  if (prop.kind === 'tree') {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.22, 1.35, 10),
      new THREE.MeshStandardMaterial({ color: '#6b472c', roughness: 0.9 }),
    )
    trunk.position.y = 0.67
    trunk.castShadow = true
    g.add(trunk)
    const foliage = new THREE.Group()
    foliage.position.y = 1.65
    const colors = ['#3e8e41', '#4ea850', '#63be5f']
    ;[[0, 0.25, 0, 0.92], [-0.5, -0.05, 0.3, 0.64], [0.48, 0.02, -0.22, 0.68], [0.05, -0.08, -0.45, 0.58]].forEach(
      ([px, py, pz, r], idx) => {
        const m = new THREE.Mesh(
          new THREE.DodecahedronGeometry(r!, 1),
          new THREE.MeshStandardMaterial({ color: colors[idx % colors.length], roughness: 0.8 }),
        )
        m.position.set(px!, py!, pz!)
        m.castShadow = true
        foliage.add(m)
      },
    )
    g.add(foliage)
    animate = (t) => {
      foliage.rotation.z = Math.sin(t * 1.1 + prop.x) * 0.035
    }
  } else if (prop.kind === 'fountain') {
    const stone = new THREE.MeshStandardMaterial({ color: '#dcd5cb', roughness: 0.75 })
    const waterMat = new THREE.MeshStandardMaterial({
      color: '#34b5c9',
      emissive: '#117185',
      emissiveIntensity: sky === 'night' ? 0.65 : 0.28,
      roughness: 0.15,
    })
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.38, 0.42, 8), stone)
    basin.position.y = 0.21
    basin.castShadow = true
    basin.receiveShadow = true
    g.add(basin)
    const water = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 1.28, 0.36, 24), waterMat)
    water.position.y = 0.26
    g.add(water)
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.05, 12), stone)
    col.position.y = 0.68
    col.castShadow = true
    g.add(col)
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.35, 0.18, 16), stone)
    bowl.position.y = 1.18
    bowl.castShadow = true
    g.add(bowl)
    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.55, 28),
      new THREE.MeshBasicMaterial({ color: '#e6fbff', transparent: true, opacity: 0.7, side: THREE.DoubleSide }),
    )
    ripple.rotation.x = -Math.PI / 2
    ripple.position.y = 0.45
    g.add(ripple)
    const jet = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.55, 10),
      new THREE.MeshBasicMaterial({ color: '#dcf8ff', transparent: true, opacity: 0.78 }),
    )
    jet.position.y = 1.48
    g.add(jet)
    animate = (t) => {
      const s = 0.65 + ((t * 0.7) % 1) * 1.15
      ripple.scale.set(s, s, 1)
      ;(ripple.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.8 - ((t * 0.7) % 1) * 0.85)
      jet.scale.y = 0.85 + Math.sin(t * 7) * 0.2
    }
  } else if (prop.kind === 'pond') {
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.1, 0.08, 32),
      new THREE.MeshStandardMaterial({
        color: '#2daec4',
        emissive: '#0c5b6e',
        emissiveIntensity: sky === 'night' ? 0.5 : 0.22,
        roughness: 0.12,
        transparent: true,
        opacity: 0.88,
      }),
    )
    water.scale.set(1.35, 1, 0.85)
    water.position.y = 0.04
    water.receiveShadow = true
    g.add(water)
    const rockMat = new THREE.MeshStandardMaterial({ color: '#9c968e', roughness: 0.9 })
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 + (i % 3) * 0.06, 0), rockMat)
      rock.position.set(Math.cos(a) * 2.75, 0.12, Math.sin(a) * 1.72)
      rock.castShadow = true
      g.add(rock)
    }
    const lilyMat = new THREE.MeshStandardMaterial({ color: '#4c9952', roughness: 0.7 })
    const lilies: THREE.Mesh[] = []
    for (const [lx, lz] of [[-0.9, 0.4], [0.85, -0.3], [0.15, 0.65]]) {
      const lily = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.03, 14), lilyMat)
      lily.position.set(lx!, 0.09, lz!)
      g.add(lily)
      lilies.push(lily)
    }
    animate = (t) => {
      lilies.forEach((l, i) => {
        l.position.y = 0.09 + Math.sin(t * 2 + i) * 0.015
      })
    }
  } else if (prop.kind === 'bridge') {
    const teak = new THREE.MeshStandardMaterial({ color: '#8f5d38', roughness: 0.75 })
    const rail = new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.7 })
    for (let i = -4; i <= 4; i++) {
      const y = 0.14 + Math.cos((i / 4.8) * (Math.PI / 2)) * 0.42
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 1.55), teak)
      plank.position.set(i * 0.36, y, 0)
      plank.castShadow = true
      plank.receiveShadow = true
      g.add(plank)
    }
    for (const sz of [-0.74, 0.74]) {
      for (const px of [-1.4, 0, 1.4]) {
        const postY = 0.14 + Math.cos((px / 1.7) * (Math.PI / 2)) * 0.42
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.78, 0.11), rail)
        post.position.set(px, postY + 0.36, sz)
        post.castShadow = true
        g.add(post)
      }
      const hand = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.09, 0.11), rail)
      hand.position.set(0, 1.15, sz)
      hand.castShadow = true
      g.add(hand)
    }
  } else if (prop.kind === 'planter') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.48, 0.62),
      new THREE.MeshStandardMaterial({ color: '#c47451', roughness: 0.8 }),
    )
    box.position.y = 0.24
    box.castShadow = true
    g.add(box)
    for (const sx of [-0.46, 0, 0.46]) {
      const bush = new THREE.Mesh(
        new THREE.SphereGeometry(0.33, 10, 10),
        new THREE.MeshStandardMaterial({ color: '#468a47', roughness: 0.8 }),
      )
      bush.position.set(sx, 0.62, 0)
      bush.castShadow = true
      g.add(bush)
    }
    const blossom = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 8, 8),
      new THREE.MeshStandardMaterial({ color: primaryColor, roughness: 0.5 }),
    )
    blossom.position.set(0, 0.92, 0.05)
    g.add(blossom)
  } else if (prop.kind === 'sofa') {
    const fabric = new THREE.MeshStandardMaterial({ color: '#c87d65', roughness: 0.82 })
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.65, 0.28), fabric)
    back.position.set(0, 0.52, -0.45)
    back.castShadow = true
    g.add(back)
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.36, 0.9), fabric)
    seat.position.set(0, 0.24, -0.02)
    seat.castShadow = true
    g.add(seat)
    const coffee = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 0.08, 18),
      new THREE.MeshStandardMaterial({ color: '#7a5236', roughness: 0.5 }),
    )
    coffee.position.set(0, 0.32, 0.92)
    coffee.castShadow = true
    g.add(coffee)
  } else if (prop.kind === 'bar') {
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 1.05, 0.95),
      new THREE.MeshStandardMaterial({ color: '#3b2c25', roughness: 0.55 }),
    )
    counter.position.y = 0.52
    counter.castShadow = true
    g.add(counter)
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(3.55, 0.1, 1.1),
      new THREE.MeshStandardMaterial({ color: '#efe9e0', roughness: 0.35 }),
    )
    top.position.y = 1.08
    g.add(top)
    const shelf = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.9, 0.22),
      new THREE.MeshStandardMaterial({ color: primaryColor, emissive: primaryColor, emissiveIntensity: 0.35 + glow * 0.4, roughness: 0.4 }),
    )
    shelf.position.set(0, 1.55, -0.58)
    g.add(shelf)
    for (const sx of [-1, 0, 1]) {
      const stool = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.18, 0.68, 12),
        new THREE.MeshStandardMaterial({ color: '#7c5c43', roughness: 0.6 }),
      )
      stool.position.set(sx, 0.34, 0.88)
      stool.castShadow = true
      g.add(stool)
    }
  } else if (prop.kind === 'stage') {
    const plat = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.36, 2.2),
      new THREE.MeshStandardMaterial({ color: '#5c4030', roughness: 0.65 }),
    )
    plat.position.y = 0.18
    plat.castShadow = true
    plat.receiveShadow = true
    g.add(plat)
    const edgeLight = new THREE.Mesh(
      new THREE.BoxGeometry(3.64, 0.08, 0.1),
      new THREE.MeshStandardMaterial({ color: primaryColor, emissive: primaryColor, emissiveIntensity: 0.8 + glow * 0.6 }),
    )
    edgeLight.position.set(0, 0.36, 1.08)
    g.add(edgeLight)
  } else if (prop.kind === 'pillar') {
    const stone = new THREE.MeshStandardMaterial({ color: '#e8e0d5', roughness: 0.72 })
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 2.6, 16), stone)
    col.position.y = 1.3
    col.castShadow = true
    g.add(col)
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 0.92), stone)
    cap.position.y = 2.64
    g.add(cap)
  } else if (prop.kind === 'arch') {
    const archMat = new THREE.MeshStandardMaterial({ color: '#f3ece4', roughness: 0.65 })
    const bannerMat = new THREE.MeshStandardMaterial({ color: primaryColor, roughness: 0.45 })
    for (const sx of [-1.2, 1.2]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.36, 2.4, 0.36), archMat)
      p.position.set(sx, 1.2, 0)
      p.castShadow = true
      g.add(p)
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.42, 0.42), bannerMat)
    beam.position.set(0, 2.55, 0)
    beam.castShadow = true
    g.add(beam)
  }

  if (isSelected) {
    const selRing = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.28, 32),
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

function buildLanternPost(sky: ResolvedSky): THREE.Group {
  const g = new THREE.Group()
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.07, 1.9, 8),
    new THREE.MeshStandardMaterial({ color: '#2e2a27', roughness: 0.6 }),
  )
  pole.position.y = 0.95
  pole.castShadow = true
  g.add(pole)
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 12),
    new THREE.MeshStandardMaterial({
      color: '#ffe5a8',
      emissive: '#ffbe55',
      emissiveIntensity: SKY_THEMES[sky].lanternGlow,
      roughness: 0.25,
    }),
  )
  bulb.position.y = 1.95
  g.add(bulb)
  return g
}

const KITCHEN_POS = new THREE.Vector3(0, 0, -WORLD_D / 2 - 0.15)

function buildWaiterAvatar(
  shirtColor: string,
  apronColor: string,
  carryingTray: 'food' | 'none' = 'none',
): THREE.Group {
  const g = new THREE.Group()
  const skinMat = new THREE.MeshStandardMaterial({ color: '#e6b892', roughness: 0.6 })
  const hairMat = new THREE.MeshStandardMaterial({ color: '#241a15', roughness: 0.85 })
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.55 })
  const apronMat = new THREE.MeshStandardMaterial({ color: apronColor, roughness: 0.72 })

  // Legs (animated via subtle bounce on the whole group)
  for (const lx of [-0.08, 0.08]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.48, 8), apronMat)
    leg.position.set(lx, 0.24, 0)
    leg.castShadow = true
    g.add(leg)
  }
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.34, 6, 10), shirtMat)
  torso.position.y = 0.72
  torso.castShadow = true
  g.add(torso)
  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.14), apronMat)
  apron.position.set(0, 0.64, 0.12)
  g.add(apron)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 12), skinMat)
  head.position.y = 1.16
  head.castShadow = true
  g.add(head)
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.156, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    hairMat,
  )
  hair.position.y = 1.19
  g.add(hair)

  if (carryingTray === 'food') {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.34), shirtMat)
    arm.position.set(0.16, 0.88, 0.22)
    g.add(arm)
    const tray = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.26, 0.04, 18),
      new THREE.MeshStandardMaterial({ color: '#d8dee6', metalness: 0.7, roughness: 0.25 }),
    )
    tray.position.set(0.08, 0.94, 0.42)
    tray.castShadow = true
    g.add(tray)
    const cloche = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#16a34a',
        emissiveIntensity: 0.75,
        metalness: 0.35,
        roughness: 0.25,
      }),
    )
    cloche.position.set(0.08, 0.96, 0.42)
    g.add(cloche)
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 10, 10),
      new THREE.MeshBasicMaterial({ color: '#4ade80', transparent: true, opacity: 0.22, depthWrite: false }),
    )
    glow.position.set(0.08, 1.04, 0.42)
    g.add(glow)
  }

  return g
}

function buildKitchenPassGroup(
  queuedCount: number,
  preparingCount: number,
  readyCount: number,
  sky: ResolvedSky,
  primaryColor: string,
): { group: THREE.Group; animate: (t: number) => void } {
  const g = new THREE.Group()
  g.position.copy(KITCHEN_POS)
  g.userData = { entityType: 'kitchen', id: 'kitchen-pass' }

  const woodMat = new THREE.MeshStandardMaterial({ color: '#2b201b', roughness: 0.65 })
  const steelMat = new THREE.MeshStandardMaterial({ color: '#d7dce2', metalness: 0.68, roughness: 0.28 })
  const darkBackMat = new THREE.MeshStandardMaterial({ color: '#1f1e21', roughness: 0.78 })
  const brassMat = new THREE.MeshStandardMaterial({ color: '#cfa557', metalness: 0.65, roughness: 0.28 })

  // Raised kitchen tile deck
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 0.14, 2.2),
    new THREE.MeshStandardMaterial({ color: '#333136', roughness: 0.8 }),
  )
  deck.position.set(0, 0.05, -0.35)
  deck.receiveShadow = true
  g.add(deck)

  // Front service pass counter
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.02, 0.82), woodMat)
  counterBase.position.set(0, 0.56, 0.35)
  counterBase.castShadow = true
  counterBase.receiveShadow = true
  g.add(counterBase)

  const passTop = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.1, 1.02), steelMat)
  passTop.position.set(0, 1.1, 0.35)
  passTop.castShadow = true
  passTop.receiveShadow = true
  g.add(passTop)

  // Back wall + kitchen canopy hood
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2.55, 0.28), darkBackMat)
  backWall.position.set(0, 1.32, -1.15)
  backWall.castShadow = true
  g.add(backWall)

  for (const sx of [-3.05, 3.05]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.55, 0.22), brassMat)
    pillar.position.set(sx, 1.32, 0.35)
    pillar.castShadow = true
    g.add(pillar)
  }

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.55, 0.38, 1.78), darkBackMat)
  canopy.position.set(0, 2.65, -0.38)
  canopy.castShadow = true
  g.add(canopy)

  const brassStrip = new THREE.Mesh(new THREE.BoxGeometry(6.35, 0.08, 0.08), brassMat)
  brassStrip.position.set(0, 2.48, 0.52)
  g.add(brassStrip)

  // Hanging heat lamps above the pass — glow brighter when food is cooking/ready!
  const lampColor = readyCount > 0 ? '#22c55e' : preparingCount > 0 ? '#f59e0b' : '#ffcf7d'
  const lampInt = readyCount > 0 ? 1.85 : preparingCount > 0 ? 1.65 : sky === 'day' ? 0.55 : 1.15
  const heatLamps: THREE.Mesh[] = []
  for (const lx of [-1.8, 0, 1.8]) {
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.22, 14), brassMat)
    shade.position.set(lx, 2.15, 0.35)
    g.add(shade)
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 10),
      new THREE.MeshStandardMaterial({
        color: lampColor,
        emissive: lampColor,
        emissiveIntensity: lampInt,
      }),
    )
    bulb.position.set(lx, 2.02, 0.35)
    g.add(bulb)
    heatLamps.push(bulb)
  }

  // Hanging order tickets along the rail (up to 6 visible)
  const visibleTickets = Math.min(6, queuedCount + preparingCount + readyCount)
  for (let i = 0; i < visibleTickets; i++) {
    const tx = -2.2 + i * 0.42
    const tColor = i < readyCount ? '#bbf7d0' : i < readyCount + preparingCount ? '#fde68a' : '#fed7aa'
    const slip = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.32, 0.02),
      new THREE.MeshStandardMaterial({ color: tColor, roughness: 0.7 }),
    )
    slip.position.set(tx, 2.32, 0.54)
    g.add(slip)
  }

  // Ready dishes sitting on the pass counter awaiting pickup!
  const readyDishes = Math.min(4, readyCount)
  for (let i = 0; i < readyDishes; i++) {
    const dishX = -1.35 + i * 0.9
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.2, 0.04, 16),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 }),
    )
    plate.position.set(dishX, 1.18, 0.42)
    g.add(plate)
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#16a34a',
        emissiveIntensity: 0.85,
      }),
    )
    dome.position.set(dishX, 1.2, 0.42)
    g.add(dome)
  }

  // Chef figure behind the pass!
  const chef = new THREE.Group()
  const chefBody = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.18, 0.36, 6, 10),
    new THREE.MeshStandardMaterial({ color: '#f9fafb', roughness: 0.65 }),
  )
  chefBody.position.y = 0.78
  chef.add(chefBody)
  const chefHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 12, 12),
    new THREE.MeshStandardMaterial({ color: '#e6b892', roughness: 0.6 }),
  )
  chefHead.position.y = 1.22
  chef.add(chefHead)
  const toqueBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.14, 0.22, 12),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }),
  )
  toqueBase.position.y = 1.44
  chef.add(toqueBase)
  const toqueTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 10, 10),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75 }),
  )
  toqueTop.position.y = 1.62
  chef.add(toqueTop)
  chef.position.set(0, 0.1, -0.45)
  g.add(chef)

  // Glowing stove / cooking ember bar + steam puffs when actively preparing!
  const steamPuffs: THREE.Mesh[] = []
  if (preparingCount > 0 || queuedCount > 0) {
    const ember = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.08, 0.35),
      new THREE.MeshStandardMaterial({
        color: '#f97316',
        emissive: '#ea580c',
        emissiveIntensity: preparingCount > 0 ? 1.8 : 0.7,
      }),
    )
    ember.position.set(-0.6, 1.15, -0.25)
    g.add(ember)

    const steamCount = Math.min(7, preparingCount * 3 + 2)
    for (let i = 0; i < steamCount; i++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.14 + (i % 3) * 0.04, 8, 8),
        new THREE.MeshBasicMaterial({
          color: '#f8fafc',
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        }),
      )
      puff.position.set(-1.3 + (i % 4) * 0.7, 1.35 + (i % 3) * 0.22, -0.25)
      g.add(puff)
      steamPuffs.push(puff)
    }
  }

  // Subtle status ring / front trim in brand or status color
  const trimColor =
    readyCount > 0 ? '#16a34a' : preparingCount > 0 ? '#f59e0b' : queuedCount > 0 ? '#ea580c' : primaryColor
  const frontTrim = new THREE.Mesh(
    new THREE.BoxGeometry(6.28, 0.07, 0.06),
    new THREE.MeshStandardMaterial({
      color: trimColor,
      emissive: trimColor,
      emissiveIntensity: queuedCount + preparingCount + readyCount > 0 ? 0.95 : 0.25,
    }),
  )
  frontTrim.position.set(0, 0.22, 0.78)
  g.add(frontTrim)

  g.traverse((obj) => {
    obj.userData = { entityType: 'kitchen', id: 'kitchen-pass' }
  })

  const animate = (t: number) => {
    if (preparingCount > 0) {
      chef.position.x = Math.sin(t * 1.4) * 1.45
      chef.position.y = 0.1 + Math.abs(Math.sin(t * 6.0)) * 0.04
    } else if (queuedCount > 0) {
      chef.position.x = Math.sin(t * 0.7) * 0.6
      chef.position.y = 0.1
    }
    heatLamps.forEach((lamp, i) => {
      if (readyCount > 0 || preparingCount > 0) {
        const mat = lamp.material as THREE.MeshStandardMaterial
        mat.emissiveIntensity = 1.2 + Math.sin(t * 4 + i) * 0.55
      }
    })
    steamPuffs.forEach((puff, i) => {
      const cycle = (t * 0.55 + i * 0.21) % 1
      puff.position.y = 1.25 + cycle * 1.35
      puff.position.x = -1.1 + (i % 4) * 0.65 + Math.sin(t * 2 + i) * 0.15
      const sc = 0.7 + cycle * 1.4
      puff.scale.setScalar(sc)
      ;(puff.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.45 * (1 - cycle))
    })
  }

  return { group: g, animate }
}

type CutawayWall = {
  id: 'north' | 'south' | 'east' | 'west'
  group: THREE.Group
  nx: number
  nz: number
  opacity: number
  mats: Array<{ mat: THREE.Material; baseOpacity: number }>
}

const DEFAULT_CAM_POS = new THREE.Vector3(17.5, 13.8, 22.5)
const DEFAULT_CAM_LOOK = new THREE.Vector3(0, 0.35, 0)

function makeWallMatSet(sky: ResolvedSky) {
  const isNight = sky === 'night'
  const isSunset = sky === 'sunset'
  return {
    plaster: new THREE.MeshStandardMaterial({
      color: isNight ? '#3a3432' : isSunset ? '#dfd0c1' : '#e6dfd3',
      roughness: 0.86,
      transparent: true,
    }),
    wainscot: new THREE.MeshStandardMaterial({
      color: isNight ? '#2e2017' : '#4a3122',
      roughness: 0.65,
      transparent: true,
    }),
    frame: new THREE.MeshStandardMaterial({
      color: isNight ? '#1b1a1e' : '#26211e',
      roughness: 0.42,
      metalness: 0.55,
      transparent: true,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: isNight ? '#6f9ad9' : isSunset ? '#ffd6b8' : '#b7e1fb',
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: isNight ? 0.24 : 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    brass: new THREE.MeshStandardMaterial({
      color: '#cfa557',
      roughness: 0.28,
      metalness: 0.8,
      transparent: true,
    }),
    sconceGlow: new THREE.MeshStandardMaterial({
      color: '#ffe5ad',
      emissive: '#ffb84d',
      emissiveIntensity: isNight ? 2.2 : isSunset ? 1.45 : 0.4,
      transparent: true,
    }),
    artFrame: new THREE.MeshStandardMaterial({
      color: '#2b2019',
      roughness: 0.45,
      transparent: true,
    }),
    artCanvasA: new THREE.MeshStandardMaterial({
      color: isNight ? '#6b473d' : '#b35c44',
      roughness: 0.78,
      transparent: true,
    }),
    artCanvasB: new THREE.MeshStandardMaterial({
      color: isNight ? '#445c63' : '#587c76',
      roughness: 0.78,
      transparent: true,
    }),
  }
}

function addWindowBay(
  parent: THREE.Group,
  mats: ReturnType<typeof makeWallMatSet>,
  width: number,
  wallH: number,
  centerX: number,
) {
  const wainscotH = 1.02
  const headerH = 0.5
  const winBottom = wainscotH
  const winTop = wallH - headerH
  const winH = winTop - winBottom
  const t = 0.24

  // Lower decorative wood wainscoting + molding cap
  const base = new THREE.Mesh(new THREE.BoxGeometry(width, wainscotH, t), mats.wainscot)
  base.position.set(centerX, wainscotH / 2, 0)
  base.castShadow = true
  base.receiveShadow = true
  parent.add(base)

  const chairRail = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.09, t + 0.09), mats.brass)
  chairRail.position.set(centerX, wainscotH, 0)
  parent.add(chairRail)

  // Upper plaster frieze & crown trim
  const frieze = new THREE.Mesh(new THREE.BoxGeometry(width, headerH, t), mats.plaster)
  frieze.position.set(centerX, wallH - headerH / 2, 0)
  frieze.castShadow = true
  parent.add(frieze)

  const crown = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, 0.14, t + 0.14), mats.wainscot)
  crown.position.set(centerX, wallH + 0.04, 0)
  crown.castShadow = true
  parent.add(crown)

  // Panoramic glass pane
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.18, winH - 0.12), mats.glass)
  glass.position.set(centerX, winBottom + winH / 2, 0)
  parent.add(glass)

  // Perimeter dark-bronze window frame
  for (const sy of [winBottom + 0.05, winTop - 0.05]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(width - 0.08, 0.08, t + 0.04), mats.frame)
    bar.position.set(centerX, sy, 0)
    parent.add(bar)
  }
  const midTransom = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, 0.055, t * 0.7), mats.frame)
  midTransom.position.set(centerX, winBottom + winH * 0.66, 0)
  parent.add(midTransom)

  const mullions = Math.max(1, Math.round(width / 1.85) - 1)
  for (let i = 1; i <= mullions; i++) {
    const mx = centerX - width / 2 + (i / (mullions + 1)) * width
    const mul = new THREE.Mesh(new THREE.BoxGeometry(0.06, winH, t * 0.72), mats.frame)
    mul.position.set(mx, winBottom + winH / 2, 0)
    parent.add(mul)
  }
}

function addPilaster(
  parent: THREE.Group,
  mats: ReturnType<typeof makeWallMatSet>,
  x: number,
  wallH: number,
  withArt = false,
  artVariant = 0,
  sconceSide = 1,
) {
  const colW = withArt ? 1.15 : 0.42
  const body = new THREE.Mesh(new THREE.BoxGeometry(colW, wallH + 0.06, 0.34), mats.plaster)
  body.position.set(x, wallH / 2, 0)
  body.castShadow = true
  body.receiveShadow = true
  parent.add(body)

  const base = new THREE.Mesh(new THREE.BoxGeometry(colW + 0.08, 1.04, 0.4), mats.wainscot)
  base.position.set(x, 0.52, 0)
  parent.add(base)

  // Warm glowing brass wall sconce facing into the dining room
  const sconceBack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.08), mats.brass)
  sconceBack.position.set(x, 2.55, sconceSide * 0.21)
  parent.add(sconceBack)
  const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 8), mats.sconceGlow)
  bulb.position.set(x, 2.55, sconceSide * 0.26)
  parent.add(bulb)

  if (withArt) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.96, 0.06), mats.artFrame)
    frame.position.set(x, 2.38, sconceSide * 0.19)
    parent.add(frame)
    const art = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.84, 0.07),
      artVariant % 2 === 0 ? mats.artCanvasA : mats.artCanvasB,
    )
    art.position.set(x, 2.38, sconceSide * 0.195)
    parent.add(art)
  }
}

function buildPerimeterWalls(sky: ResolvedSky): CutawayWall[] {
  const wallH = 4.45
  const trackMats = (m: ReturnType<typeof makeWallMatSet>) =>
    Object.values(m).map((mat) => ({ mat, baseOpacity: mat.opacity }))

  const createWall = (id: CutawayWall['id'], nx: number, nz: number): { wall: CutawayWall; m: ReturnType<typeof makeWallMatSet> } => {
    const m = makeWallMatSet(sky)
    const group = new THREE.Group()
    group.name = `cutaway-wall-${id}`
    return {
      wall: { id, group, nx, nz, opacity: 1, mats: trackMats(m) },
      m,
    }
  }

  // North Wall (z = -WORLD_D / 2, flanking Kitchen Pass cleanly)
  const north = createWall('north', 0, -1)
  north.wall.group.position.set(0, 0, -WORLD_D / 2)
  addPilaster(north.wall.group, north.m, -WORLD_W / 2 + 0.2, wallH, false, 0, 1)
  addWindowBay(north.wall.group, north.m, 4.1, wallH, -9.75)
  addPilaster(north.wall.group, north.m, -7.1, wallH, true, 0, 1)
  addWindowBay(north.wall.group, north.m, 3.1, wallH, -5.0)
  addPilaster(north.wall.group, north.m, -3.35, wallH, false, 0, 1)
  addPilaster(north.wall.group, north.m, 3.35, wallH, false, 0, 1)
  addWindowBay(north.wall.group, north.m, 3.1, wallH, 5.0)
  addPilaster(north.wall.group, north.m, 7.1, wallH, true, 1, 1)
  addWindowBay(north.wall.group, north.m, 4.1, wallH, 9.75)
  addPilaster(north.wall.group, north.m, WORLD_W / 2 - 0.2, wallH, false, 0, 1)

  // South Wall (z = +WORLD_D / 2, open center archway)
  const south = createWall('south', 0, 1)
  south.wall.group.position.set(0, 0, WORLD_D / 2)
  addPilaster(south.wall.group, south.m, -WORLD_W / 2 + 0.2, wallH, false, 0, -1)
  addWindowBay(south.wall.group, south.m, 4.4, wallH, -9.6)
  addPilaster(south.wall.group, south.m, -6.8, wallH, true, 1, -1)
  addWindowBay(south.wall.group, south.m, 3.4, wallH, -4.5)
  addPilaster(south.wall.group, south.m, -2.62, wallH, false, 0, -1)
  addPilaster(south.wall.group, south.m, 2.62, wallH, false, 0, -1)
  addWindowBay(south.wall.group, south.m, 3.4, wallH, 4.5)
  addPilaster(south.wall.group, south.m, 6.8, wallH, true, 0, -1)
  addWindowBay(south.wall.group, south.m, 4.4, wallH, 9.6)
  addPilaster(south.wall.group, south.m, WORLD_W / 2 - 0.2, wallH, false, 0, -1)

  // West Wall (x = -WORLD_W / 2)
  const west = createWall('west', -1, 0)
  west.wall.group.position.set(-WORLD_W / 2, 0, 0)
  west.wall.group.rotation.y = Math.PI / 2
  addWindowBay(west.wall.group, west.m, 4.8, wallH, -6.2)
  addPilaster(west.wall.group, west.m, -3.25, wallH, true, 0, 1)
  addWindowBay(west.wall.group, west.m, 5.1, wallH, 0)
  addPilaster(west.wall.group, west.m, 3.25, wallH, true, 1, 1)
  addWindowBay(west.wall.group, west.m, 4.8, wallH, 6.2)

  // East Wall (x = +WORLD_W / 2)
  const east = createWall('east', 1, 0)
  east.wall.group.position.set(WORLD_W / 2, 0, 0)
  east.wall.group.rotation.y = -Math.PI / 2
  addWindowBay(east.wall.group, east.m, 4.8, wallH, -6.2)
  addPilaster(east.wall.group, east.m, -3.25, wallH, true, 1, 1)
  addWindowBay(east.wall.group, east.m, 5.1, wallH, 0)
  addPilaster(east.wall.group, east.m, 3.25, wallH, true, 0, 1)
  addWindowBay(east.wall.group, east.m, 4.8, wallH, 6.2)

  return [north.wall, south.wall, west.wall, east.wall]
}

function buildMountainRange(sky: ResolvedSky): THREE.Group {
  const g = new THREE.Group()
  const nearColor = sky === 'night' ? '#1c2b47' : sky === 'sunset' ? '#9c626e' : '#5e7e7a'
  const farColor = sky === 'night' ? '#152038' : sky === 'sunset' ? '#6b4d6e' : '#7a98b0'
  const capColor = sky === 'night' ? '#92abcf' : sky === 'sunset' ? '#ffd0b0' : '#f1f5f9'

  const nearMat = new THREE.MeshStandardMaterial({ color: nearColor, roughness: 0.96, flatShading: true })
  const farMat = new THREE.MeshStandardMaterial({ color: farColor, roughness: 0.98, flatShading: true })
  const capMat = new THREE.MeshStandardMaterial({
    color: capColor,
    emissive: sky === 'night' ? '#3a4e7a' : '#000000',
    emissiveIntensity: sky === 'night' ? 0.2 : 0,
    roughness: 0.92,
    flatShading: true,
  })

  // Outer alpine peak ring
  const farCount = 24
  for (let i = 0; i < farCount; i++) {
    const ang = (i / farCount) * Math.PI * 2 + (i % 2) * 0.08
    const dist = 62 + ((i * 19) % 14)
    const h = 15 + ((i * 13) % 16)
    const r = 12 + ((i * 7) % 8)
    const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5 + (i % 3)), farMat)
    peak.position.set(Math.cos(ang) * dist, h / 2 - 1.2, Math.sin(ang) * dist)
    peak.rotation.y = i * 1.1
    g.add(peak)

    if (h >= 21) {
      const capH = h * 0.3
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.31, capH, 5 + (i % 3)), capMat)
      cap.position.set(Math.cos(ang) * dist, h - capH / 2 - 1.15, Math.sin(ang) * dist)
      cap.rotation.y = i * 1.1
      g.add(cap)
    }
  }

  // Closer foothill ridge ring
  const nearCount = 18
  for (let i = 0; i < nearCount; i++) {
    const ang = (i / nearCount) * Math.PI * 2 + 0.17
    const dist = 46 + ((i * 11) % 8)
    const h = 7.5 + ((i * 9) % 9)
    const r = 10 + ((i * 5) % 6)
    const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), nearMat)
    hill.position.set(Math.cos(ang) * dist, h / 2 - 1.1, Math.sin(ang) * dist)
    hill.rotation.y = i * 0.7
    g.add(hill)
  }

  return g
}

export function Floor3DCanvas({
  tables,
  props,
  sessionsByLabel,
  orders = [],
  serviceRequests = [],
  getTableState,
  floorMaterial,
  primaryColor,
  skyMode,
  selectedEntity,
  editMode,
  placingPropKind,
  cameraCommand,
  autoRotate = false,
  heightClass = 'h-[580px]',
  showKitchenPass = true,
  hideHint = false,
  onSelectTable,
  onSelectProp,
  onSelectKitchen,
  onClearSelection,
  onMoveTable,
  onMoveProp,
  onPlaceProp,
}: {
  tables: CanvasTable[]
  props: FloorProp[]
  sessionsByLabel: Map<string, ActiveTableSessionView>
  orders?: OrderWithItems[]
  serviceRequests?: CanvasServiceRequest[]
  getTableState: (t: CanvasTable) => CanvasTableState
  floorMaterial: FloorMaterial
  primaryColor: string
  skyMode: ResolvedSky
  selectedEntity: { type: 'table' | 'prop'; id: string } | null
  editMode: boolean
  placingPropKind: FloorPropKind | null
  cameraCommand: { kind: 'orbit' | 'top' | 'reset'; seq: number }
  autoRotate?: boolean
  heightClass?: string
  showKitchenPass?: boolean
  hideHint?: boolean
  onSelectTable: (id: string) => void
  onSelectProp: (id: string) => void
  onSelectKitchen?: () => void
  onClearSelection?: () => void
  onMoveTable: (id: string, layoutX: number, layoutY: number) => void
  onMoveProp: (id: string, x: number, y: number) => void
  onPlaceProp: (kind: FloorPropKind, x: number, y: number) => void
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [pins, setPins] = useState<
    Array<{
      id: string
      label: string
      x: number
      y: number
      total?: number
      state: CanvasTableState
      selected: boolean
      pingType?: string
      qrReview?: boolean
    }>
  >([])
  const [staffPins, setStaffPins] = useState<
    Array<{ key: string; name: string; kind: 'runner' | 'waiter'; x: number; y: number }>
  >([])
  const [kitchenPin, setKitchenPin] = useState<{ x: number; y: number; queued: number; preparing: number; ready: number } | null>(null)

  const sceneDataRef = useRef({
    tables,
    props,
    sessionsByLabel,
    getTableState,
    primaryColor,
    selectedEntity,
    editMode,
    placingPropKind,
    onSelectTable,
    onSelectProp,
    onSelectKitchen,
    onClearSelection,
    onMoveTable,
    onMoveProp,
    onPlaceProp,
  })
  sceneDataRef.current = {
    tables,
    props,
    sessionsByLabel,
    getTableState,
    primaryColor,
    selectedEntity,
    editMode,
    placingPropKind,
    onSelectTable,
    onSelectProp,
    onSelectKitchen,
    onClearSelection,
    onMoveTable,
    onMoveProp,
    onPlaceProp,
  }

  const sceneRef = useRef<THREE.Scene | null>(null)
  const hemiRef = useRef<THREE.HemisphereLight | null>(null)
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null)
  const fillLightRef = useRef<THREE.DirectionalLight | null>(null)
  const surroundRef = useRef<THREE.Mesh | null>(null)
  const skyGroupRef = useRef<THREE.Group | null>(null)
  const wallsGroupRef = useRef<THREE.Group | null>(null)
  const cutawayWallsRef = useRef<CutawayWall[]>([])
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const dynamicGroupRef = useRef<THREE.Group | null>(null)
  const liveMotionGroupRef = useRef<THREE.Group | null>(null)
  const floorMeshRef = useRef<THREE.Mesh | null>(null)
  const floorEdgeRef = useRef<THREE.Mesh | null>(null)
  const animatorsRef = useRef<Array<(t: number) => void>>([])
  const liveAnimatorsRef = useRef<Array<(t: number) => void>>([])
  const elapsedTimeRef = useRef(0)
  const tripStartsRef = useRef<Map<string, number>>(new Map())
  const staffAvatarsRef = useRef<
    Array<{ key: string; name: string; kind: 'runner' | 'waiter'; obj: THREE.Group }>
  >([])
  const kitchenCountsRef = useRef<{ queued: number; preparing: number; ready: number }>({
    queued: 0,
    preparing: 0,
    ready: 0,
  })
  const skyAnimatorsRef = useRef<Array<(t: number) => void>>([])
  const beaconMeshesRef = useRef<THREE.Mesh[]>([])
  const tablePositionsRef = useRef<
    Array<{
      id: string
      label: string
      pos: THREE.Vector3
      total?: number
      state: CanvasTableState
      selected: boolean
      pingType?: string
      qrReview?: boolean
    }>
  >([])
  const targetCamRef = useRef<{ pos: THREE.Vector3; look: THREE.Vector3 } | null>(null)

  // Initialize Three.js WebGL scene ONCE
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const scene = new THREE.Scene()
    sceneRef.current = scene
    const st = SKY_THEMES[skyMode]
    scene.background = new THREE.Color(st.bg)
    scene.fog = new THREE.Fog(st.fog, 48, 128)

    const width = Math.max(300, container.clientWidth)
    const height = Math.max(420, container.clientHeight)
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 220)
    camera.position.copy(DEFAULT_CAM_POS)
    cameraRef.current = camera

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.02
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04)
    scene.environment = envTarget.texture
    pmrem.dispose()
    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.maxPolarAngle = Math.PI / 2.15
    controls.minPolarAngle = 0.1
    controls.minDistance = 8
    controls.maxDistance = 48
    controls.autoRotateSpeed = 0.55
    controls.target.copy(DEFAULT_CAM_LOOK)
    controlsRef.current = controls

    const hemi = new THREE.HemisphereLight(st.hemiTop, st.hemiBottom, st.hemiInt)
    scene.add(hemi)
    hemiRef.current = hemi

    const sunLight = new THREE.DirectionalLight(st.sunColor, st.sunInt)
    sunLight.position.set(...st.sunPos)
    sunLight.castShadow = true
    sunLight.shadow.mapSize.set(2048, 2048)
    sunLight.shadow.camera.near = 2
    sunLight.shadow.camera.far = 70
    sunLight.shadow.camera.left = -20
    sunLight.shadow.camera.right = 20
    sunLight.shadow.camera.top = 18
    sunLight.shadow.camera.bottom = -18
    sunLight.shadow.bias = -0.0005
    scene.add(sunLight)
    sunLightRef.current = sunLight

    const fill = new THREE.DirectionalLight(st.fillColor, st.fillInt)
    fill.position.set(-14, 10, -12)
    scene.add(fill)
    fillLightRef.current = fill

    const surround = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshStandardMaterial({ color: st.surround, roughness: 0.98 }),
    )
    surround.rotation.x = -Math.PI / 2
    surround.position.y = -0.45
    surround.receiveShadow = true
    scene.add(surround)
    surroundRef.current = surround

    const skyGroup = new THREE.Group()
    scene.add(skyGroup)
    skyGroupRef.current = skyGroup

    const wallsGroup = new THREE.Group()
    scene.add(wallsGroup)
    wallsGroupRef.current = wallsGroup

    // Venue floor slab + edge curb with procedural PBR map + bumpMap
    const matInfo = getFloorMaterial(floorMaterial)
    const floorTex = createFloorPbrTextures(floorMaterial)
    const floorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(WORLD_W, 0.38, WORLD_D),
      new THREE.MeshStandardMaterial({
        map: floorTex.map,
        bumpMap: floorTex.bumpMap,
        bumpScale: floorMaterial === 'marble' ? 0.015 : 0.045,
        roughness: floorMaterial === 'marble' ? 0.32 : floorMaterial === 'grass' ? 0.95 : 0.68,
        metalness: floorMaterial === 'marble' ? 0.08 : 0.04,
      }),
    )
    floorMesh.position.y = -0.19
    floorMesh.receiveShadow = true
    scene.add(floorMesh)
    floorMeshRef.current = floorMesh

    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(WORLD_W + 0.4, 0.24, WORLD_D + 0.4),
      new THREE.MeshStandardMaterial({ color: matInfo.edge, roughness: 0.78 }),
    )
    curb.position.y = -0.29
    curb.receiveShadow = true
    scene.add(curb)
    floorEdgeRef.current = curb

    // Lush architectural courtyard grounds surrounding the dining room so it feels alive & grounded!
    const surroundDeco = new THREE.Group()

    // Warm stone entry patio & stepping stones leading up to the front edge
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#c9c0b2', roughness: 0.9 })
    const darkStoneMat = new THREE.MeshStandardMaterial({ color: '#8f8679', roughness: 0.88 })
    const woodTrimMat = new THREE.MeshStandardMaterial({ color: '#3b2c23', roughness: 0.65 })

    // Front stepped entry stairs
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 1.1), stoneMat)
    step1.position.set(0, -0.26, WORLD_D / 2 + 0.55)
    step1.receiveShadow = true
    surroundDeco.add(step1)
    const step2 = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.14, 1.0), stoneMat)
    step2.position.set(0, -0.37, WORLD_D / 2 + 1.35)
    step2.receiveShadow = true
    surroundDeco.add(step2)

    // Entry stepping-stone walkway
    for (let i = 0; i < 4; i++) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2.6 + (i % 2) * 0.2, 0.08, 0.95), stoneMat)
      slab.position.set(0, -0.42, WORLD_D / 2 + 2.6 + i * 1.45)
      slab.receiveShadow = true
      surroundDeco.add(slab)
    }

    // Welcome mat at front threshold
    const matMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.03, 1.1),
      new THREE.MeshStandardMaterial({ color: '#4a352a', roughness: 0.95 }),
    )
    matMesh.position.set(0, 0.01, WORLD_D / 2 - 0.65)
    surroundDeco.add(matMesh)

    // Sleek Maitre-d' Host Podium near entrance
    const podium = new THREE.Group()
    const podBody = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.1, 0.58), woodTrimMat)
    podBody.position.y = 0.55
    podBody.castShadow = true
    podium.add(podBody)
    const podTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.08, 0.72),
      new THREE.MeshStandardMaterial({ color: '#c49a6c', roughness: 0.4 }),
    )
    podTop.position.y = 1.12
    podium.add(podTop)
    const podBook = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.04, 0.34),
      new THREE.MeshStandardMaterial({ color: primaryColor || '#800e16', roughness: 0.5 }),
    )
    podBook.position.set(0, 1.18, 0)
    podBook.rotation.x = 0.08
    podium.add(podBook)
    podium.position.set(3.2, 0, WORLD_D / 2 - 1.1)
    podium.rotation.y = -0.35
    surroundDeco.add(podium)

    // Low stone garden parapet bordering back + sides (leaving front entrance open)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(WORLD_W + 2.4, 0.72, 0.55), darkStoneMat)
    backWall.position.set(0, 0.06, -WORLD_D / 2 - 1.15)
    backWall.castShadow = true
    backWall.receiveShadow = true
    surroundDeco.add(backWall)
    const backCap = new THREE.Mesh(new THREE.BoxGeometry(WORLD_W + 2.6, 0.12, 0.72), stoneMat)
    backCap.position.set(0, 0.46, -WORLD_D / 2 - 1.15)
    surroundDeco.add(backCap)

    for (const sx of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, WORLD_D + 1.8), darkStoneMat)
      sideWall.position.set(sx * (WORLD_W / 2 + 1.15), -0.02, -0.2)
      sideWall.castShadow = true
      sideWall.receiveShadow = true
      surroundDeco.add(sideWall)
    }

    // Perimeter sculpted hedge beds + multi-layered courtyard trees around the garden!
    const hedgeColors = ['#3c6e42', '#4a8048', '#5b9254']
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4028', roughness: 0.9 })
    function addCourtyardTree(tx: number, tz: number, scale = 1) {
      const tGroup = new THREE.Group()
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scale, 0.24 * scale, 1.8 * scale, 8), trunkMat)
      trunk.position.y = 0.9 * scale
      trunk.castShadow = true
      tGroup.add(trunk)
      for (const [ox, oy, oz, r, ci] of [
        [0, 2.25, 0, 1.15, 0],
        [-0.55, 1.95, 0.35, 0.78, 1],
        [0.58, 2.05, -0.28, 0.82, 2],
        [0.12, 2.85, 0.12, 0.72, 1],
      ] as const) {
        const leaf = new THREE.Mesh(
          new THREE.DodecahedronGeometry(r * scale, 1),
          new THREE.MeshStandardMaterial({ color: hedgeColors[ci], roughness: 0.82 }),
        )
        leaf.position.set(ox * scale, oy * scale, oz * scale)
        leaf.castShadow = true
        tGroup.add(leaf)
      }
      tGroup.position.set(tx, -0.45, tz)
      surroundDeco.add(tGroup)
    }

    // Back row landscaped trees & flowering shrubs
    addCourtyardTree(-10.5, -WORLD_D / 2 - 2.9, 1.18)
    addCourtyardTree(-4.2, -WORLD_D / 2 - 3.2, 0.95)
    addCourtyardTree(4.6, -WORLD_D / 2 - 3.1, 1.05)
    addCourtyardTree(10.8, -WORLD_D / 2 - 2.7, 1.22)
    // Side framing trees
    addCourtyardTree(-WORLD_W / 2 - 3.1, -3.2, 1.05)
    addCourtyardTree(-WORLD_W / 2 - 3.2, 4.6, 0.95)
    addCourtyardTree(WORLD_W / 2 + 3.0, -2.5, 1.12)
    addCourtyardTree(WORLD_W / 2 + 3.2, 4.8, 0.92)
    // Front entrance flanking planters & warm low shrubs
    for (const fx of [-5.8, -3.6, 3.6, 5.8]) {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.36, 0.56, 12),
        new THREE.MeshStandardMaterial({ color: '#b56c4b', roughness: 0.78 }),
      )
      pot.position.set(fx, -0.17, WORLD_D / 2 + 1.0)
      pot.castShadow = true
      surroundDeco.add(pot)
      const shrub = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.48, 1),
        new THREE.MeshStandardMaterial({ color: hedgeColors[Math.abs(Math.round(fx)) % 3], roughness: 0.8 }),
      )
      shrub.position.set(fx, 0.28, WORLD_D / 2 + 1.0)
      shrub.castShadow = true
      surroundDeco.add(shrub)
    }
    for (let i = -4; i <= 4; i++) {
      if (Math.abs(i) === 2) continue
      const b1 = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.68 + (Math.abs(i) % 2) * 0.14, 1),
        new THREE.MeshStandardMaterial({ color: hedgeColors[Math.abs(i) % 3], roughness: 0.84 }),
      )
      b1.position.set(i * 2.55, 0.05, -WORLD_D / 2 - 2.0)
      b1.castShadow = true
      surroundDeco.add(b1)
    }

    // Side beams/posts are now built as cutaway glass-window walls so viewer side never blocks tables!
    // Keep only the welcoming front entrance arch.

    // Elegant entrance welcome arch framing the steps
    for (const ax of [-2.4, 2.4]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.6, 0.22), woodTrimMat)
      pillar.position.set(ax, 1.8, WORLD_D / 2 + 0.05)
      pillar.castShadow = true
      surroundDeco.add(pillar)
    }
    const archHeader = new THREE.Mesh(
      new THREE.BoxGeometry(5.3, 0.28, 0.34),
      new THREE.MeshStandardMaterial({ color: '#3b2c23', roughness: 0.6 }),
    )
    archHeader.position.set(0, 3.65, WORLD_D / 2 + 0.05)
    archHeader.castShadow = true
    surroundDeco.add(archHeader)
    const archTrim = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.1, 0.38),
      new THREE.MeshStandardMaterial({ color: '#c8a258', metalness: 0.55, roughness: 0.32 }),
    )
    archTrim.position.set(0, 3.65, WORLD_D / 2 + 0.05)
    surroundDeco.add(archTrim)

    scene.add(surroundDeco)

    const dynamicGroup = new THREE.Group()
    scene.add(dynamicGroup)
    dynamicGroupRef.current = dynamicGroup

    const liveMotionGroup = new THREE.Group()
    scene.add(liveMotionGroup)
    liveMotionGroupRef.current = liveMotionGroup

    // Raycasting
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
    const hitPoint = new THREE.Vector3()
    let dragging: { type: 'table' | 'prop'; id: string; obj: THREE.Object3D } | null = null
    let pointerDownPos = { x: 0, y: 0 }

    function setPointer(e: PointerEvent) {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
    }

    function findEntityObj(hit: THREE.Object3D): { type: 'table' | 'prop'; id: string; root: THREE.Object3D } | null {
      let cur: THREE.Object3D | null = hit
      while (cur) {
        if (cur.userData?.entityType && cur.userData?.id && cur.parent === dynamicGroup) {
          return { type: cur.userData.entityType, id: cur.userData.id, root: cur }
        }
        cur = cur.parent
      }
      return null
    }

    const onPointerDown = (e: PointerEvent) => {
      targetCamRef.current = null
      pointerDownPos = { x: e.clientX, y: e.clientY }
      setPointer(e)
      raycaster.setFromCamera(pointer, camera)

      const sRef = sceneDataRef.current
      if (sRef.editMode && sRef.placingPropKind) {
        if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
          sRef.onPlaceProp(sRef.placingPropKind, toLayoutX(hitPoint.x), toLayoutY(hitPoint.z))
        }
        return
      }

      const hits = raycaster.intersectObjects([...dynamicGroup.children, ...liveMotionGroup.children], true)
      if (hits.length > 0) {
        const kitchenHit = hits[0]!.object.userData?.entityType === 'kitchen'
        if (kitchenHit) {
          sRef.onSelectKitchen?.()
          return
        }
        const entity = findEntityObj(hits[0]!.object)
        if (entity) {
          if (entity.type === 'table') sRef.onSelectTable(entity.id)
          else sRef.onSelectProp(entity.id)
          if (sRef.editMode) {
            dragging = { type: entity.type, id: entity.id, obj: entity.root }
            controls.enabled = false
          }
        }
      }
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return
      setPointer(e)
      raycaster.setFromCamera(pointer, camera)
      if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
        const cx = Math.max(-WORLD_W / 2 + 1.2, Math.min(WORLD_W / 2 - 1.2, hitPoint.x))
        const cz = Math.max(-WORLD_D / 2 + 1.2, Math.min(WORLD_D / 2 - 1.2, hitPoint.z))
        dragging.obj.position.x = cx
        dragging.obj.position.z = cz
      }
    }

    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y)
      if (!dragging) {
        // Short click on empty floor dismisses open table inspector cleanly!
        if (moved < 5 && !sceneDataRef.current.placingPropKind) {
          setPointer(e)
          raycaster.setFromCamera(pointer, camera)
          const hits = raycaster.intersectObjects([...dynamicGroup.children, ...liveMotionGroup.children], true)
          if (hits.length === 0) {
            sceneDataRef.current.onClearSelection?.()
          }
        }
        return
      }
      const lx = toLayoutX(dragging.obj.position.x)
      const ly = toLayoutY(dragging.obj.position.z)
      if (moved > 4) {
        if (dragging.type === 'table') sceneDataRef.current.onMoveTable(dragging.id, lx, ly)
        else sceneDataRef.current.onMoveProp(dragging.id, lx, ly)
      }
      dragging = null
      controls.enabled = true
    }

    renderer.domElement.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)

    const onResize = () => {
      if (!container) return
      const w = Math.max(300, container.clientWidth)
      const h = Math.max(420, container.clientHeight)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    const ro = new ResizeObserver(onResize)
    ro.observe(container)

    let rafId = 0
    let frameCount = 0
    const clock = new THREE.Clock()
    const proj = new THREE.Vector3()

    const renderLoop = () => {
      rafId = requestAnimationFrame(renderLoop)
      const t = clock.getElapsedTime()
      elapsedTimeRef.current = t

      if (targetCamRef.current) {
        camera.position.lerp(targetCamRef.current.pos, 0.08)
        controls.target.lerp(targetCamRef.current.look, 0.08)
        if (camera.position.distanceTo(targetCamRef.current.pos) < 0.15) {
          targetCamRef.current = null
        }
      }

      controls.update()

      // Auto-cutaway any perimeter wall facing the camera so the dining floor is always unobstructed!
      const cdx = camera.position.x - controls.target.x
      const cdz = camera.position.z - controls.target.z
      const cdLen = Math.hypot(cdx, cdz) || 1
      const cnx = cdx / cdLen
      const cnz = cdz / cdLen
      for (const wall of cutawayWallsRef.current) {
        const dot = cnx * wall.nx + cnz * wall.nz
        const targetOp = dot > 0.12 ? 0 : 1
        wall.opacity += (targetOp - wall.opacity) * 0.14
        if (wall.opacity < 0.03) {
          wall.opacity = 0
          wall.group.visible = false
        } else {
          wall.group.visible = true
          for (const entry of wall.mats) {
            entry.mat.opacity = entry.baseOpacity * wall.opacity
          }
        }
      }

      animatorsRef.current.forEach((fn) => fn(t))
      liveAnimatorsRef.current.forEach((fn) => fn(t))
      skyAnimatorsRef.current.forEach((fn) => fn(t))
      beaconMeshesRef.current.forEach((m, i) => {
        const s = 1 + ((t * 0.8 + i * 0.3) % 1) * 0.65
        m.scale.set(s, s, 1)
        ;(m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.65 - ((t * 0.8 + i * 0.3) % 1) * 0.65)
      })

      renderer.render(scene, camera)

      // Update projected pins smoothly — ALWAYS clear when zone has 0 tables!
      frameCount += 1
      if (frameCount % 2 === 0) {
        const w = renderer.domElement.clientWidth
        const h = renderer.domElement.clientHeight

        if (showKitchenPass) {
          proj.set(KITCHEN_POS.x, 3.25, KITCHEN_POS.z + 0.1)
          proj.project(camera)
          if (proj.z < 1) {
            setKitchenPin({
              x: (proj.x * 0.5 + 0.5) * w,
              y: (-proj.y * 0.5 + 0.5) * h,
              queued: kitchenCountsRef.current.queued,
              preparing: kitchenCountsRef.current.preparing,
              ready: kitchenCountsRef.current.ready,
            })
          }
        }

        if (staffAvatarsRef.current.length === 0) {
          setStaffPins((prev) => (prev.length === 0 ? prev : []))
        } else {
          const nextStaffPins = staffAvatarsRef.current
            .map((av) => {
              proj.set(av.obj.position.x, av.obj.position.y + 1.62, av.obj.position.z)
              proj.project(camera)
              if (proj.z >= 1) return null
              return {
                key: av.key,
                name: av.name,
                kind: av.kind,
                x: (proj.x * 0.5 + 0.5) * w,
                y: (-proj.y * 0.5 + 0.5) * h,
              }
            })
            .filter((p): p is { key: string; name: string; kind: 'runner' | 'waiter'; x: number; y: number } => Boolean(p))
          setStaffPins(nextStaffPins)
        }

        if (tablePositionsRef.current.length === 0) {
          setPins((prev) => (prev.length === 0 ? prev : []))
        } else {
          const nextPins = tablePositionsRef.current.map((tp) => {
            proj.copy(tp.pos)
            proj.project(camera)
            return {
              id: tp.id,
              label: tp.label,
              x: (proj.x * 0.5 + 0.5) * w,
              y: (-proj.y * 0.5 + 0.5) * h,
              total: tp.total,
              state: tp.state,
              selected: tp.selected,
              pingType: tp.pingType,
              qrReview: tp.qrReview,
            }
          })
          setPins(nextPins)
        }
      }
    }
    renderLoop()

    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      controls.dispose()
      floorTex.map.dispose()
      floorTex.bumpMap.dispose()
      envTarget.dispose()
      renderer.dispose()
    }
  }, [])

  // Update Sun / Moon / Stars / Clouds / Lighting whenever IST sky mode changes
  useEffect(() => {
    const scene = sceneRef.current
    const skyGroup = skyGroupRef.current
    if (!scene || !skyGroup) return

    const st = SKY_THEMES[skyMode]
    scene.background = new THREE.Color(st.bg)
    scene.fog = new THREE.Fog(st.fog, 48, 128)
    hemiRef.current?.color.set(st.hemiTop)
    hemiRef.current?.groundColor.set(st.hemiBottom)
    if (hemiRef.current) hemiRef.current.intensity = st.hemiInt
    sunLightRef.current?.color.set(st.sunColor)
    if (sunLightRef.current) {
      sunLightRef.current.intensity = st.sunInt
      sunLightRef.current.position.set(...st.sunPos)
    }
    fillLightRef.current?.color.set(st.fillColor)
    if (fillLightRef.current) fillLightRef.current.intensity = st.fillInt
    if (surroundRef.current) {
      ;(surroundRef.current.material as THREE.MeshStandardMaterial).color.set(st.surround)
    }

    while (skyGroup.children.length > 0) skyGroup.remove(skyGroup.children[0]!)
    const sAnims: Array<(t: number) => void> = []

    // Distant layered mountain peaks encircling the venue, tinted to IST time of day!
    skyGroup.add(buildMountainRange(skyMode))

    // Rebuild decorative glass-window cutaway walls matched to day/sunset/night lighting
    if (wallsGroupRef.current) {
      while (wallsGroupRef.current.children.length > 0) {
        wallsGroupRef.current.remove(wallsGroupRef.current.children[0]!)
      }
      const nextWalls = buildPerimeterWalls(skyMode)
      for (const w of nextWalls) {
        wallsGroupRef.current.add(w.group)
      }
      cutawayWallsRef.current = nextWalls
    }

    // Corner courtyard lantern posts + warm ambient floor light pools!
    for (const [lx, lz] of [
      [-WORLD_W / 2 - 0.5, -WORLD_D / 2 - 0.5],
      [WORLD_W / 2 + 0.5, -WORLD_D / 2 - 0.5],
      [-WORLD_W / 2 - 0.5, WORLD_D / 2 + 0.5],
      [WORLD_W / 2 + 0.5, WORLD_D / 2 + 0.5],
    ]) {
      const lantern = buildLanternPost(skyMode)
      lantern.position.set(lx!, -0.1, lz!)
      skyGroup.add(lantern)
      if (skyMode !== 'day') {
        const pool = new THREE.Mesh(
          new THREE.CircleGeometry(2.6, 20),
          new THREE.MeshBasicMaterial({
            color: '#ffb74d',
            transparent: true,
            opacity: skyMode === 'night' ? 0.14 : 0.08,
            depthWrite: false,
          }),
        )
        pool.rotation.x = -Math.PI / 2
        pool.position.set(lx! * 0.9, 0.02, lz! * 0.9)
        skyGroup.add(pool)
      }
    }

    // Overhead warm Edison bistro string lights spanning across the pergola!
    const bulbMat = new THREE.MeshBasicMaterial({
      color: skyMode === 'day' ? '#fff3cc' : '#ffcf75',
    })
    const wireMat = new THREE.LineBasicMaterial({
      color: skyMode === 'day' ? '#524942' : '#2f2c2b',
      transparent: true,
      opacity: 0.65,
    })
    const bulbMeshes: THREE.Mesh[] = []
    for (const zLine of [-WORLD_D * 0.34, 0, WORLD_D * 0.34]) {
      const curvePts: THREE.Vector3[] = []
      const count = 13
      for (let i = 0; i <= count; i++) {
        const u = i / count
        const x = (u - 0.5) * (WORLD_W - 0.4)
        const sag = Math.sin(u * Math.PI) * 0.72
        const y = 4.55 - sag
        curvePts.push(new THREE.Vector3(x, y, zLine))
        if (i > 0 && i < count && i % 1 === 0) {
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(skyMode === 'day' ? 0.065 : 0.1, 8, 8), bulbMat)
          bulb.position.set(x, y - 0.11, zLine)
          skyGroup.add(bulb)
          bulbMeshes.push(bulb)
          if (skyMode !== 'day') {
            const halo = new THREE.Mesh(
              new THREE.SphereGeometry(0.24, 8, 8),
              new THREE.MeshBasicMaterial({
                color: '#ffb74d',
                transparent: true,
                opacity: skyMode === 'night' ? 0.24 : 0.12,
                depthWrite: false,
              }),
            )
            halo.position.copy(bulb.position)
            skyGroup.add(halo)
          }
        }
      }
      const lineGeo = new THREE.BufferGeometry().setFromPoints(curvePts)
      skyGroup.add(new THREE.Line(lineGeo, wireMat))
    }

    if (skyMode === 'night' || skyMode === 'sunset') {
      const warmBistroLight = new THREE.PointLight(
        skyMode === 'night' ? '#ffbe6b' : '#ff9e58',
        skyMode === 'night' ? 28 : 16,
        36,
        1.5,
      )
      warmBistroLight.position.set(0, 5.2, 0)
      skyGroup.add(warmBistroLight)
    }

    if (skyMode === 'day' || skyMode === 'sunset') {
      const sunOrb = new THREE.Mesh(
        new THREE.SphereGeometry(2.6, 20, 20),
        new THREE.MeshBasicMaterial({ color: skyMode === 'day' ? '#ffe066' : '#ff8c42' }),
      )
      sunOrb.position.set(skyMode === 'day' ? -9 : -14, skyMode === 'day' ? 16 : 9, -24)
      skyGroup.add(sunOrb)

      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(3.8, 16, 16),
        new THREE.MeshBasicMaterial({
          color: skyMode === 'day' ? '#fff3b0' : '#ffb76b',
          transparent: true,
          opacity: 0.28,
        }),
      )
      halo.position.copy(sunOrb.position)
      skyGroup.add(halo)

      // Drifting fluffy low-poly clouds
      const cloudMat = new THREE.MeshBasicMaterial({
        color: skyMode === 'day' ? '#ffffff' : '#ffd8be',
        transparent: true,
        opacity: 0.85,
      })
      for (let i = 0; i < 4; i++) {
        const cloud = new THREE.Group()
        for (const [cx, cy, r] of [[0, 0, 1.3], [-1.2, -0.2, 0.9], [1.2, -0.2, 0.95]]) {
          const puff = new THREE.Mesh(new THREE.SphereGeometry(r!, 10, 10), cloudMat)
          puff.position.set(cx!, cy!, 0)
          cloud.add(puff)
        }
        const baseX = -22 + i * 15
        cloud.position.set(baseX, 13 + (i % 2) * 3, -18 - i * 3)
        skyGroup.add(cloud)
        sAnims.push((t) => {
          cloud.position.x = ((baseX + t * 0.65 + 32) % 64) - 32
        })
      }
    } else {
      // Visible Glowing Moon + Twinkling 320-Star Dome positioned cleanly behind the venue!
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(2.3, 24, 24),
        new THREE.MeshBasicMaterial({ color: '#f1f5ff' }),
      )
      moon.position.set(-10, 14, -22)
      skyGroup.add(moon)
      const moonHalo = new THREE.Mesh(
        new THREE.SphereGeometry(3.8, 18, 18),
        new THREE.MeshBasicMaterial({ color: '#9bbaff', transparent: true, opacity: 0.2, depthWrite: false }),
      )
      moonHalo.position.copy(moon.position)
      skyGroup.add(moonHalo)

      const starGeo = new THREE.BufferGeometry()
      const starCount = 320
      const posArr = new Float32Array(starCount * 3)
      for (let i = 0; i < starCount; i++) {
        const ang = (i * 2.399) % (Math.PI * 2)
        const rad = 22 + (i % 16) * 2.1
        posArr[i * 3] = Math.cos(ang) * rad
        posArr[i * 3 + 1] = 6 + ((i * 7) % 26)
        posArr[i * 3 + 2] = Math.sin(ang) * rad
      }
      starGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3))
      const stars = new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({ color: '#fff9e6', size: 0.48, transparent: true, opacity: 0.92 }),
      )
      skyGroup.add(stars)
      sAnims.push((t) => {
        ;(stars.material as THREE.PointsMaterial).opacity = 0.68 + Math.sin(t * 2.2) * 0.24
      })
    }

    if (bulbMeshes.length > 0 && skyMode !== 'day') {
      sAnims.push((t) => {
        bulbMeshes.forEach((b, idx) => {
          const s = 0.94 + Math.sin(t * 3 + idx * 0.7) * 0.08
          b.scale.setScalar(s)
        })
      })
    }

    skyAnimatorsRef.current = sAnims
  }, [skyMode])

  // Swap floor surface texture dynamically when zone material changes
  useEffect(() => {
    if (!floorMeshRef.current || !floorEdgeRef.current) return
    const tex = createFloorPbrTextures(floorMaterial)
    const mat = floorMeshRef.current.material as THREE.MeshStandardMaterial
    mat.map?.dispose()
    mat.bumpMap?.dispose()
    mat.map = tex.map
    mat.bumpMap = tex.bumpMap
    mat.bumpScale = floorMaterial === 'marble' ? 0.015 : 0.045
    mat.roughness = floorMaterial === 'marble' ? 0.32 : floorMaterial === 'grass' ? 0.95 : 0.68
    mat.needsUpdate = true
    const info = getFloorMaterial(floorMaterial)
    ;(floorEdgeRef.current.material as THREE.MeshStandardMaterial).color.set(info.edge)
  }, [floorMaterial])

  // Camera glide presets
  useEffect(() => {
    if (cameraCommand.seq === 0) return
    if (cameraCommand.kind === 'top') {
      targetCamRef.current = { pos: new THREE.Vector3(0, 27, 0.2), look: new THREE.Vector3(0, 0, 0) }
    } else {
      targetCamRef.current = { pos: DEFAULT_CAM_POS.clone(), look: DEFAULT_CAM_LOOK.clone() }
    }
  }, [cameraCommand])

  // Smooth orbital auto-rotation toggle (pauses automatically while editing/placing props)
  useEffect(() => {
    if (!controlsRef.current) return
    controlsRef.current.autoRotate = Boolean(autoRotate && !editMode)
  }, [autoRotate, editMode])

  // Rebuild dynamic 3D tables (with guests!) & decor props immediately on any zone/status/layout change
  useEffect(() => {
    const group = dynamicGroupRef.current
    if (!group) return
    while (group.children.length > 0) group.remove(group.children[0]!)

    const anims: Array<(t: number) => void> = []
    const beacons: THREE.Mesh[] = []
    const labelTargets: typeof tablePositionsRef.current = []

    for (const p of props) {
      const isSel = selectedEntity?.type === 'prop' && selectedEntity.id === p.id
      const { group: pg, animate } = buildRealisticProp(
        p,
        primaryColor,
        isSel,
        SKY_THEMES[skyMode].lanternGlow,
        skyMode === 'night',
      )
      pg.position.set(toWorldX(p.x), 0, toWorldZ(p.y))
      pg.rotation.y = (p.rotation * Math.PI) / 180
      pg.scale.setScalar(p.scale || 1)
      group.add(pg)
      if (animate) anims.push(animate)
    }

    tables.forEach((t, idx) => {
      const st = getTableState(t)
      const isSel = selectedEntity?.type === 'table' && selectedEntity.id === t.id
      const { group: tg, animate, beaconMesh } = buildTableGroup(t, st, primaryColor, isSel, skyMode, idx)
      const wx = toWorldX(t.layoutX ?? 500)
      const wz = toWorldZ(t.layoutY ?? 500)
      tg.position.set(wx, 0, wz)
      group.add(tg)
      if (animate) anims.push(animate)
      if (beaconMesh) beacons.push(beaconMesh)

      const sess = sessionsByLabel.get(t.label.toLowerCase())
      const openPing = serviceRequests.find((r) => r.tableLabel.toLowerCase() === t.label.toLowerCase())
      labelTargets.push({
        id: t.id,
        label: t.label,
        pos: new THREE.Vector3(wx, st === 'available' ? 1.55 : 1.95, wz),
        total: sess?.totalInr,
        state: st,
        selected: isSel,
        pingType: openPing?.type,
        qrReview: !sess && t.qrMode === 'review',
      })
    })

    animatorsRef.current = anims
    beaconMeshesRef.current = beacons
    tablePositionsRef.current = labelTargets
    if (tables.length === 0) setPins([])
  }, [tables, props, sessionsByLabel, serviceRequests, getTableState, primaryColor, selectedEntity, skyMode])

  // Live 3D Kitchen Pass + moving animated order orbs & Waiter/Runner avatars (100% client-driven from existing live data!)
  useEffect(() => {
    const group = liveMotionGroupRef.current
    if (!group) return
    while (group.children.length > 0) group.remove(group.children[0]!)

    const queuedOrders = orders.filter((o) => o.status === 'sent_to_kitchen' || o.status === 'approved')
    const preparingOrders = orders.filter((o) => o.status === 'preparing')
    const readyOrders = orders.filter((o) => o.status === 'ready')
    const verifyOrders = orders.filter((o) => o.status === 'pending_verification')

    kitchenCountsRef.current = {
      queued: queuedOrders.length,
      preparing: preparingOrders.length,
      ready: readyOrders.length,
    }

    const anims: Array<(t: number) => void> = []

    if (showKitchenPass) {
      const { group: kp, animate: kpAnim } = buildKitchenPassGroup(
        queuedOrders.length,
        preparingOrders.length,
        readyOrders.length,
        skyMode,
        primaryColor,
      )
      group.add(kp)
      anims.push(kpAnim)
    }

    const tableByLabel = new Map(tables.map((t) => [t.label.toLowerCase(), t]))
    const passDoor = new THREE.Vector3(0, 0, -WORLD_D / 2 + 1.0)
    const hostStand = new THREE.Vector3(2.8, 0, WORLD_D / 2 - 1.5)
    const nowT = elapsedTimeRef.current
    const activeTripKeys = new Set<string>()
    const nextStaffAvatars: Array<{ key: string; name: string; kind: 'runner' | 'waiter'; obj: THREE.Group }> = []

    const getTripStart = (key: string): number => {
      activeTripKeys.add(key)
      const existing = tripStartsRef.current.get(key)
      if (existing !== undefined) return existing
      tripStartsRef.current.set(key, nowT)
      return nowT
    }

    const shortName = (raw?: string | null, fallback = 'Waiter'): string => {
      const cleaned = raw?.trim()
      if (!cleaned) return fallback
      return cleaned.split(/\s+/)[0]!.slice(0, 14)
    }

    // 1. Sent-to-Kitchen glowing ticket orbs — arcs Table → Kitchen Pass ONCE (no repeat loop!)
    const seenQueuedTables = new Set<string>()
    const queuedSamples = queuedOrders.filter((o) => {
      const lbl = o.tableLabel.toLowerCase()
      if (seenQueuedTables.has(lbl) || !tableByLabel.has(lbl)) return false
      seenQueuedTables.add(lbl)
      return true
    }).slice(0, 6)

    queuedSamples.forEach((ord, idx) => {
      const tbl = tableByLabel.get(ord.tableLabel.toLowerCase())!
      const tripKey = `ticket:${ord.id}`
      const startAt = getTripStart(tripKey)

      const start = new THREE.Vector3(toWorldX(tbl.layoutX ?? 500), 1.35, toWorldZ(tbl.layoutY ?? 500))
      const end = new THREE.Vector3(passDoor.x + (idx - 1) * 0.4, 1.55, KITCHEN_POS.z + 0.5)

      const mid = start.clone().lerp(end, 0.5)
      mid.y = 3.2
      const curve = new THREE.QuadraticBezierCurve3(start, mid, end)
      const pathGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(20))
      const pathMat = new THREE.LineBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.3 })
      const pathLine = new THREE.Line(pathGeo, pathMat)
      group.add(pathLine)

      const ticketOrb = new THREE.Group()
      const card = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.36, 0.05),
        new THREE.MeshStandardMaterial({ color: '#fff7ed', emissive: '#f97316', emissiveIntensity: 0.85 }),
      )
      ticketOrb.add(card)
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 8, 8),
        new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.25, depthWrite: false }),
      )
      ticketOrb.add(halo)
      group.add(ticketOrb)

      const DURATION = 2.6
      anims.push((t) => {
        const u = Math.min(1, Math.max(0, (t - startAt) / DURATION))
        if (u >= 1) {
          ticketOrb.visible = false
          pathMat.opacity = 0.08
          return
        }
        const p = curve.getPoint(u)
        ticketOrb.position.copy(p)
        ticketOrb.rotation.y = t * 2.2
      })
    })

    // 2. Ready orders: animated 3D Waiter/Runner carrying dish tray from Kitchen Pass → Table ONCE!
    const seenReadyTables = new Set<string>()
    const readySamples = readyOrders.filter((o) => {
      const lbl = o.tableLabel.toLowerCase()
      if (seenReadyTables.has(lbl) || !tableByLabel.has(lbl)) return false
      seenReadyTables.add(lbl)
      return true
    }).slice(0, 4)

    readySamples.forEach((ord, idx) => {
      const tbl = tableByLabel.get(ord.tableLabel.toLowerCase())!
      const tripKey = `runner:${ord.id}`
      const startAt = getTripStart(tripKey)

      const target = new THREE.Vector3(toWorldX(tbl.layoutX ?? 500), 0, toWorldZ(tbl.layoutY ?? 500))
      const dir = target.clone().sub(passDoor).normalize()
      const stopPoint = target.clone().addScaledVector(dir, -1.28)

      const pathGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(passDoor.x, 0.08, passDoor.z),
        new THREE.Vector3(stopPoint.x, 0.08, stopPoint.z),
      ])
      const pathMat = new THREE.LineBasicMaterial({ color: '#22c55e', transparent: true, opacity: 0.4 })
      group.add(new THREE.Line(pathGeo, pathMat))

      const runner = buildRealisticWaiter('#ffffff', '#1f2937', 'food')
      group.add(runner)
      nextStaffAvatars.push({
        key: tripKey,
        name: shortName(ord.assignedToName, 'Runner'),
        kind: 'runner',
        obj: runner,
      })

      const DURATION = 4.2
      anims.push((t) => {
        const u = Math.min(1, Math.max(0, (t - startAt) / DURATION))
        runner.position.lerpVectors(passDoor, stopPoint, u)
        runner.position.y = u < 1 ? Math.abs(Math.sin(t * 7.5 + idx)) * 0.07 : 0
        runner.lookAt(target.x, runner.position.y, target.z)
        pathMat.opacity = u < 1 ? 0.4 : 0.14
      })
    })

    // 3. Pending verification OR live service pings: Waiter avatar walks ONCE to attend table!
    const attendEntries: Array<{ key: string; tableLabel: string; staffName: string }> = []
    const seenAttend = new Set<string>(Array.from(seenReadyTables))

    for (const ord of verifyOrders) {
      const lbl = ord.tableLabel.toLowerCase()
      if (seenAttend.has(lbl) || !tableByLabel.has(lbl)) continue
      seenAttend.add(lbl)
      attendEntries.push({
        key: `verify:${ord.id}`,
        tableLabel: lbl,
        staffName: shortName(ord.assignedToName, 'Waiter'),
      })
    }
    for (const req of serviceRequests) {
      const lbl = req.tableLabel.toLowerCase()
      if (seenAttend.has(lbl) || !tableByLabel.has(lbl)) continue
      seenAttend.add(lbl)
      const tableOrder = orders.find(
        (o) => o.tableLabel.toLowerCase() === lbl && o.status !== 'cancelled' && o.assignedToName,
      )
      attendEntries.push({
        key: `ping:${req.id}`,
        tableLabel: lbl,
        staffName: shortName(tableOrder?.assignedToName, 'Waiter'),
      })
    }

    attendEntries.slice(0, 3).forEach((entry, idx) => {
      const tbl = tableByLabel.get(entry.tableLabel)!
      const startAt = getTripStart(entry.key)

      const target = new THREE.Vector3(toWorldX(tbl.layoutX ?? 500), 0, toWorldZ(tbl.layoutY ?? 500))
      const dir = target.clone().sub(hostStand).normalize()
      const stopPoint = target.clone().addScaledVector(dir, -1.32)

      const waiter = buildRealisticWaiter(primaryColor || '#800e16', '#18181b', 'none')
      group.add(waiter)
      nextStaffAvatars.push({
        key: entry.key,
        name: entry.staffName,
        kind: 'waiter',
        obj: waiter,
      })

      const DURATION = 3.8
      anims.push((t) => {
        const u = Math.min(1, Math.max(0, (t - startAt) / DURATION))
        waiter.position.lerpVectors(hostStand, stopPoint, u)
        waiter.position.y = u < 1 ? Math.abs(Math.sin(t * 6.5 + idx)) * 0.06 : 0
        waiter.lookAt(target.x, waiter.position.y, target.z)
      })
    })

    // Prune completed trips so future new orders/pings get their own fresh 1-time walk!
    for (const key of Array.from(tripStartsRef.current.keys())) {
      if (!activeTripKeys.has(key)) tripStartsRef.current.delete(key)
    }

    staffAvatarsRef.current = nextStaffAvatars
    if (nextStaffAvatars.length === 0) setStaffPins([])
    liveAnimatorsRef.current = anims
  }, [orders, serviceRequests, tables, skyMode, primaryColor, showKitchenPass])

  return (
    <div className={cn('relative w-full overflow-hidden', heightClass)}>
      <div
        ref={containerRef}
        className={cn(
          'h-full w-full',
          editMode && placingPropKind ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing',
        )}
      />

      {/* Crisp Google Maps style floating 3D projected Kitchen Pass & Table pins! */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {showKitchenPass && kitchenPin ? (
          <button
            type="button"
            onClick={() => onSelectKitchen?.()}
            style={{
              left: `${kitchenPin.x}px`,
              top: `${kitchenPin.y}px`,
            }}
            className={cn(
              'pointer-events-auto absolute flex -translate-x-1/2 -translate-y-full items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10.5px] font-bold shadow-lg backdrop-blur-sm transition-transform hover:scale-105',
              kitchenPin.ready > 0
                ? 'border-[#16a34a] bg-[#16a34a] text-white'
                : kitchenPin.preparing > 0
                  ? 'border-[#d97706] bg-[#d97706] text-white'
                  : 'border-white/25 bg-[#1b1615]/92 text-white',
            )}
          >
            <span>👨‍🍳</span>
            <span>Kitchen Pass</span>
            {kitchenPin.queued > 0 ? (
              <span className="rounded-full bg-white/20 px-1.5 font-mono text-[9.5px]">{kitchenPin.queued} new</span>
            ) : null}
            {kitchenPin.preparing > 0 ? (
              <span className="rounded-full bg-white/25 px-1.5 font-mono text-[9.5px]">{kitchenPin.preparing} cooking</span>
            ) : null}
            {kitchenPin.ready > 0 ? (
              <span className="animate-pulse rounded-full bg-white px-1.5 font-mono text-[9.5px] text-[#167c41]">
                {kitchenPin.ready} ready
              </span>
            ) : null}
          </button>
        ) : null}

        {staffPins.map((sp) => (
          <div
            key={sp.key}
            style={{ left: `${sp.x}px`, top: `${sp.y}px` }}
            className={cn(
              'pointer-events-none absolute flex -translate-x-1/2 -translate-y-full items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold shadow-md backdrop-blur-sm',
              sp.kind === 'runner'
                ? 'border-[#16a34a] bg-[#16a34a]/95 text-white'
                : 'border-white/50 bg-[#1c1917]/90 text-white',
            )}
          >
            <span className="leading-none">{sp.kind === 'runner' ? '🍽️' : '👤'}</span>
            <span>{sp.name}</span>
          </div>
        ))}

        {pins.map((pin) => {
          const badgeBg =
            pin.state === 'bill'
              ? '#d12c42'
              : pin.state === 'ready'
                ? '#16a34a'
                : pin.state === 'verify'
                  ? '#d97706'
                  : pin.state === 'occupied'
                    ? primaryColor
                    : pin.qrReview
                      ? '#1f4d80'
                      : '#ffffff'
          const darkText = pin.state === 'available' && !pin.qrReview
          const icon =
            pin.pingType === 'water'
              ? '💧'
              : pin.pingType === 'call_waiter'
                ? '🙋'
                : pin.pingType === 'bill' || pin.state === 'bill'
                  ? '🧾'
                  : pin.state === 'ready'
                    ? '🍽️'
                    : pin.state === 'verify'
                      ? '🔔'
                      : pin.state === 'occupied'
                        ? '👥'
                        : pin.qrReview
                          ? '⭐'
                          : ''
          return (
            <button
              key={pin.id}
              type="button"
              onClick={() => onSelectTable(pin.id)}
              style={{
                left: `${pin.x}px`,
                top: `${pin.y}px`,
                backgroundColor: badgeBg,
                color: darkText ? '#241514' : '#ffffff',
                borderColor: pin.selected ? '#111111' : darkText ? '#d8cfc5' : 'rgba(255,255,255,0.55)',
              }}
              className={cn(
                'pointer-events-auto absolute flex -translate-x-1/2 -translate-y-full items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-bold shadow-md transition-transform hover:scale-110',
                (pin.state === 'bill' || pin.state === 'ready' || pin.state === 'verify' || pin.pingType) && 'animate-pulse',
                pin.selected && 'ring-2 ring-white',
              )}
            >
              {icon ? <span className="text-[11px] leading-none">{icon}</span> : null}
              <span>{pin.label}</span>
              {typeof pin.total === 'number' && pin.total > 0 ? (
                <span className="opacity-95">{formatInr(pin.total)}</span>
              ) : null}
            </button>
          )
        })}
      </div>

      {/* Subtle navigation hint (hidden in pure fullscreen mode!) */}
      {!hideHint ? (
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-full border border-line bg-white/90 px-3 py-1 text-[10.5px] font-medium text-ink shadow-sm backdrop-blur-sm">
          {editMode && placingPropKind
            ? `Click on the floor to place ${placingPropKind}`
            : editMode
              ? 'Drag tables or decor to rearrange · Scroll to zoom'
              : 'Drag to orbit 360° · Right-drag to pan · Scroll to zoom'}
        </div>
      ) : null}
    </div>
  )
}
