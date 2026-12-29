'use client'

import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { FloorMaterial, FloorProp, FloorPropKind } from '@/lib/floor-scene'
import { getFloorMaterial } from '@/lib/floor-scene'
import type { ActiveTableSessionView } from '@/lib/services/orders'
import { formatInr } from '@/lib/format'
import { cn } from '@/lib/utils'

export type CanvasTable = {
  id: string
  label: string
  zone: string
  seats: number
  qrCode: string
  layoutX: number | null
  layoutY: number | null
  shape: 'square' | 'round' | 'booth' | 'rect'
}

export type CanvasTableState = 'available' | 'occupied' | 'verify' | 'ready' | 'bill'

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
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(30,60,20,0.08)'
      ctx.fillRect(rx, ry, 10, 4)
    }
  } else {
    const step = material === 'marble' ? 128 : 64
    for (let y = 0; y < 512; y += step) {
      for (let x = 0; x < 512; x += step) {
        if (((x + y) / step) % 2 === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.12)'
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

  for (const [lx, lz] of [
    [-0.18, -0.17],
    [0.18, -0.17],
    [-0.18, 0.17],
    [0.18, 0.17],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.42, 6), wood)
    leg.position.set(lx!, 0.21, lz!)
    leg.castShadow = true
    g.add(leg)
  }
  return g
}

function buildTableGroup(
  table: CanvasTable,
  state: CanvasTableState,
  primaryColor: string,
  isSelected: boolean,
): { group: THREE.Group; ringMesh: THREE.Mesh; beaconMesh?: THREE.Mesh } {
  const g = new THREE.Group()
  g.userData = { entityType: 'table', id: table.id }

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

  // Floor status glow ring
  const ringRadius = table.shape === 'rect' ? 1.45 : table.shape === 'booth' ? 1.25 : 1.15
  const ringGeo = new THREE.RingGeometry(ringRadius * 0.82, ringRadius, 36)
  const ringMat = new THREE.MeshBasicMaterial({
    color: isSelected ? primaryColor : stateColor,
    transparent: true,
    opacity: isSelected ? 0.88 : state === 'available' ? 0.3 : 0.62,
    side: THREE.DoubleSide,
  })
  const ringMesh = new THREE.Mesh(ringGeo, ringMat)
  ringMesh.rotation.x = -Math.PI / 2
  ringMesh.position.y = 0.025
  g.add(ringMesh)

  const woodDark = '#5d3e2a'
  const tabletopMat = new THREE.MeshStandardMaterial({
    color: state === 'available' ? '#f6efe6' : '#fffaf4',
    roughness: 0.42,
    metalness: 0.05,
  })
  const baseMat = new THREE.MeshStandardMaterial({ color: '#3b3330', roughness: 0.55, metalness: 0.35 })

  const topY = 0.78
  let topGeo: THREE.BufferGeometry
  if (table.shape === 'round') {
    topGeo = new THREE.CylinderGeometry(0.76, 0.74, 0.09, 28)
  } else if (table.shape === 'rect') {
    topGeo = new THREE.BoxGeometry(2.05, 0.09, 1.05)
  } else if (table.shape === 'booth') {
    topGeo = new THREE.BoxGeometry(1.65, 0.09, 0.95)
  } else {
    topGeo = new THREE.BoxGeometry(1.25, 0.09, 1.25)
  }

  const top = new THREE.Mesh(topGeo, tabletopMat)
  top.position.y = topY
  top.castShadow = true
  top.receiveShadow = true
  top.userData = { entityType: 'table', id: table.id }
  g.add(top)

  // Rim accent stripe on tabletop matching live status
  const rimMat = new THREE.MeshStandardMaterial({ color: stateColor, roughness: 0.4 })
  const rim = new THREE.Mesh(
    table.shape === 'round'
      ? new THREE.CylinderGeometry(0.78, 0.78, 0.035, 28)
      : table.shape === 'rect'
        ? new THREE.BoxGeometry(2.09, 0.035, 1.09)
        : table.shape === 'booth'
          ? new THREE.BoxGeometry(1.69, 0.035, 0.99)
          : new THREE.BoxGeometry(1.29, 0.035, 1.29),
    rimMat,
  )
  rim.position.y = topY - 0.045
  g.add(rim)

  // Pedestal base
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.72, 12), baseMat)
  ped.position.y = 0.36
  ped.castShadow = true
  g.add(ped)
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.05, 16), baseMat)
  foot.position.y = 0.025
  foot.receiveShadow = true
  g.add(foot)

  // Small table centerpiece vase / candle when seated
  if (state !== 'available') {
    const vase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.09, 0.22, 10),
      new THREE.MeshStandardMaterial({ color: stateColor, emissive: stateColor, emissiveIntensity: 0.35, roughness: 0.3 }),
    )
    vase.position.y = topY + 0.14
    g.add(vase)
  }

  // Chairs / booth bench
  const chairTint = state === 'available' ? '#a99582' : stateColor
  if (table.shape === 'round') {
    const count = Math.max(2, Math.min(6, table.seats))
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2
      const ch = buildChairMesh(chairTint, woodDark)
      ch.position.set(Math.cos(ang) * 0.98, 0, Math.sin(ang) * 0.98)
      ch.rotation.y = -ang - Math.PI / 2
      g.add(ch)
    }
  } else if (table.shape === 'booth') {
    // Plush curved backrest sofa bench behind table + 2 chairs opposite
    const benchMat = new THREE.MeshStandardMaterial({ color: state === 'available' ? '#7a5f50' : primaryColor, roughness: 0.75 })
    const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.42, 0.52), benchMat)
    benchSeat.position.set(0, 0.21, -0.78)
    benchSeat.castShadow = true
    g.add(benchSeat)
    const benchBack = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.9, 0.18), benchMat)
    benchBack.position.set(0, 0.56, -0.98)
    benchBack.castShadow = true
    g.add(benchBack)
    for (const sx of [-0.46, 0.46]) {
      const ch = buildChairMesh(chairTint, woodDark)
      ch.position.set(sx, 0, 0.78)
      ch.rotation.y = Math.PI
      g.add(ch)
    }
  } else if (table.shape === 'rect') {
    for (const sx of [-0.58, 0, 0.58]) {
      const c1 = buildChairMesh(chairTint, woodDark)
      c1.position.set(sx, 0, -0.76)
      g.add(c1)
      const c2 = buildChairMesh(chairTint, woodDark)
      c2.position.set(sx, 0, 0.76)
      c2.rotation.y = Math.PI
      g.add(c2)
    }
  } else {
    const chOffsets: Array<[number, number, number]> = [
      [0, -0.82, 0],
      [0, 0.82, Math.PI],
      [-0.82, 0, Math.PI / 2],
      [0.82, 0, -Math.PI / 2],
    ]
    for (const [cx, cz, ry] of chOffsets.slice(0, Math.max(2, Math.min(4, table.seats)))) {
      const ch = buildChairMesh(chairTint, woodDark)
      ch.position.set(cx, 0, cz)
      ch.rotation.y = ry
      g.add(ch)
    }
  }

  let beaconMesh: THREE.Mesh | undefined
  if (state === 'ready' || state === 'bill' || state === 'verify') {
    beaconMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.12, 32),
      new THREE.MeshBasicMaterial({ color: stateColor, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    )
    beaconMesh.rotation.x = -Math.PI / 2
    beaconMesh.position.y = 0.04
    g.add(beaconMesh)
  }

  return { group: g, ringMesh, beaconMesh }
}

function buildPropGroup(
  prop: FloorProp,
  primaryColor: string,
  isSelected: boolean,
): { group: THREE.Group; animate?: (t: number) => void } {
  const g = new THREE.Group()
  g.userData = { entityType: 'prop', id: prop.id }
  let animate: ((t: number) => void) | undefined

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
    const puffs: Array<[number, number, number, number]> = [
      [0, 0.25, 0, 0.92],
      [-0.5, -0.05, 0.3, 0.64],
      [0.48, 0.02, -0.22, 0.68],
      [0.05, -0.08, -0.45, 0.58],
    ]
    puffs.forEach(([px, py, pz, r], idx) => {
      const m = new THREE.Mesh(
        new THREE.DodecahedronGeometry(r, 1),
        new THREE.MeshStandardMaterial({ color: colors[idx % colors.length], roughness: 0.8 }),
      )
      m.position.set(px, py, pz)
      m.castShadow = true
      foliage.add(m)
    })
    g.add(foliage)
    animate = (t) => {
      foliage.rotation.z = Math.sin(t * 1.1 + prop.x) * 0.035
    }
  } else if (prop.kind === 'fountain') {
    const stone = new THREE.MeshStandardMaterial({ color: '#dcd5cb', roughness: 0.75 })
    const waterMat = new THREE.MeshStandardMaterial({
      color: '#34b5c9',
      emissive: '#117185',
      emissiveIntensity: 0.28,
      roughness: 0.15,
      metalness: 0.2,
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
        emissiveIntensity: 0.22,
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
      new THREE.MeshStandardMaterial({ color: primaryColor, emissive: primaryColor, emissiveIntensity: 0.2, roughness: 0.4 }),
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
      new THREE.BoxGeometry(3.64, 0.06, 0.08),
      new THREE.MeshStandardMaterial({ color: primaryColor, emissive: primaryColor, emissiveIntensity: 0.9 }),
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

export function Floor3DCanvas({
  tables,
  props,
  sessionsByLabel,
  getTableState,
  floorMaterial,
  primaryColor,
  paperColor,
  selectedEntity,
  editMode,
  placingPropKind,
  cameraCommand,
  onSelectTable,
  onSelectProp,
  onMoveTable,
  onMoveProp,
  onPlaceProp,
}: {
  tables: CanvasTable[]
  props: FloorProp[]
  sessionsByLabel: Map<string, ActiveTableSessionView>
  getTableState: (t: CanvasTable) => CanvasTableState
  floorMaterial: FloorMaterial
  primaryColor: string
  paperColor: string
  selectedEntity: { type: 'table' | 'prop'; id: string } | null
  editMode: boolean
  placingPropKind: FloorPropKind | null
  cameraCommand: { kind: 'orbit' | 'top' | 'reset'; seq: number }
  onSelectTable: (id: string) => void
  onSelectProp: (id: string) => void
  onMoveTable: (id: string, layoutX: number, layoutY: number) => void
  onMoveProp: (id: string, x: number, y: number) => void
  onPlaceProp: (kind: FloorPropKind, x: number, y: number) => void
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [pins, setPins] = useState<
    Array<{ id: string; label: string; x: number; y: number; total?: number; state: CanvasTableState; selected: boolean }>
  >([])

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
    onMoveTable,
    onMoveProp,
    onPlaceProp,
  }

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const controlsRef = useRef<OrbitControls | null>(null)
  const dynamicGroupRef = useRef<THREE.Group | null>(null)
  const floorMeshRef = useRef<THREE.Mesh | null>(null)
  const floorEdgeRef = useRef<THREE.Mesh | null>(null)
  const animatorsRef = useRef<Array<(t: number) => void>>([])
  const beaconMeshesRef = useRef<THREE.Mesh[]>([])
  const tablePositionsRef = useRef<Array<{ id: string; label: string; pos: THREE.Vector3; total?: number; state: CanvasTableState; selected: boolean }>>([])
  const targetCamRef = useRef<{ pos: THREE.Vector3; look: THREE.Vector3 } | null>(null)

  // Initialize Three.js WebGL scene ONCE
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(paperColor || '#f4f0e8')
    scene.fog = new THREE.Fog(paperColor || '#f4f0e8', 36, 68)

    const width = Math.max(300, container.clientWidth)
    const height = Math.max(380, container.clientHeight)
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 120)
    camera.position.set(16, 17, 20)
    cameraRef.current = camera

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.06
    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.maxPolarAngle = Math.PI / 2.18
    controls.minPolarAngle = 0.1
    controls.minDistance = 8
    controls.maxDistance = 42
    controls.target.set(0, 0, 0)
    controlsRef.current = controls

    // Warm sunlit architectural lighting
    const hemi = new THREE.HemisphereLight('#fffaf0', '#b7a99a', 0.95)
    scene.add(hemi)

    const sun = new THREE.DirectionalLight('#fff6e8', 1.45)
    sun.position.set(14, 24, 16)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.camera.near = 2
    sun.shadow.camera.far = 65
    sun.shadow.camera.left = -18
    sun.shadow.camera.right = 18
    sun.shadow.camera.top = 15
    sun.shadow.camera.bottom = -15
    sun.shadow.bias = -0.0005
    scene.add(sun)

    const fill = new THREE.DirectionalLight('#d8e9ff', 0.35)
    fill.position.set(-14, 10, -12)
    scene.add(fill)

    // Subtle ground surround plane
    const surround = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 120),
      new THREE.MeshStandardMaterial({ color: '#eae4da', roughness: 0.98 }),
    )
    surround.rotation.x = -Math.PI / 2
    surround.position.y = -0.42
    surround.receiveShadow = true
    scene.add(surround)

    // Main architectural venue floor slab
    const matInfo = getFloorMaterial(floorMaterial)
    const floorTex = makeFloorTexture(floorMaterial)
    const floorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(WORLD_W, 0.38, WORLD_D),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85, metalness: 0.04 }),
    )
    floorMesh.position.y = -0.19
    floorMesh.receiveShadow = true
    scene.add(floorMesh)
    floorMeshRef.current = floorMesh

    // Raised border curb around venue slab
    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(WORLD_W + 0.35, 0.24, WORLD_D + 0.35),
      new THREE.MeshStandardMaterial({ color: matInfo.edge, roughness: 0.78 }),
    )
    curb.position.y = -0.29
    curb.receiveShadow = true
    scene.add(curb)
    floorEdgeRef.current = curb

    const dynamicGroup = new THREE.Group()
    scene.add(dynamicGroup)
    dynamicGroupRef.current = dynamicGroup

    // Raycasting for click selection & 3D drag-to-move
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

      // If armed with a prop placement tool, drop prop right on the floor!
      const sRef = sceneDataRef.current
      if (sRef.editMode && sRef.placingPropKind) {
        if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
          sRef.onPlaceProp(sRef.placingPropKind, toLayoutX(hitPoint.x), toLayoutY(hitPoint.z))
        }
        return
      }

      const hits = raycaster.intersectObjects(dynamicGroup.children, true)
      if (hits.length > 0) {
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
      if (!dragging) return
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y)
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
      const h = Math.max(380, container.clientHeight)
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

      if (targetCamRef.current) {
        camera.position.lerp(targetCamRef.current.pos, 0.08)
        controls.target.lerp(targetCamRef.current.look, 0.08)
        if (camera.position.distanceTo(targetCamRef.current.pos) < 0.15) {
          targetCamRef.current = null
        }
      }

      controls.update()
      animatorsRef.current.forEach((fn) => fn(t))
      beaconMeshesRef.current.forEach((m, i) => {
        const s = 1 + ((t * 0.8 + i * 0.3) % 1) * 0.65
        m.scale.set(s, s, 1)
        ;(m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.6 - ((t * 0.8 + i * 0.3) % 1) * 0.6)
      })

      renderer.render(scene, camera)

      // Update projected crisp HTML pins smoothly every 2nd frame
      frameCount += 1
      if (frameCount % 2 === 0 && tablePositionsRef.current.length > 0) {
        const w = renderer.domElement.clientWidth
        const h = renderer.domElement.clientHeight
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
          }
        })
        setPins(nextPins)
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
      floorTex.dispose()
      renderer.dispose()
    }
  }, [paperColor])

  // Swap floor surface texture dynamically when zone material changes
  useEffect(() => {
    if (!floorMeshRef.current || !floorEdgeRef.current) return
    const tex = makeFloorTexture(floorMaterial)
    const mat = floorMeshRef.current.material as THREE.MeshStandardMaterial
    mat.map?.dispose()
    mat.map = tex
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
      targetCamRef.current = { pos: new THREE.Vector3(16, 17, 20), look: new THREE.Vector3(0, 0, 0) }
    }
  }, [cameraCommand])

  // Rebuild dynamic 3D tables & decor props whenever state/layout updates
  useEffect(() => {
    const group = dynamicGroupRef.current
    if (!group) return
    while (group.children.length > 0) {
      group.remove(group.children[0]!)
    }

    const anims: Array<(t: number) => void> = []
    const beacons: THREE.Mesh[] = []
    const labelTargets: typeof tablePositionsRef.current = []

    for (const p of props) {
      const isSel = selectedEntity?.type === 'prop' && selectedEntity.id === p.id
      const { group: pg, animate } = buildPropGroup(p, primaryColor, isSel)
      pg.position.set(toWorldX(p.x), 0, toWorldZ(p.y))
      pg.rotation.y = (p.rotation * Math.PI) / 180
      pg.scale.setScalar(p.scale || 1)
      group.add(pg)
      if (animate) anims.push(animate)
    }

    for (const t of tables) {
      const st = getTableState(t)
      const isSel = selectedEntity?.type === 'table' && selectedEntity.id === t.id
      const { group: tg, beaconMesh } = buildTableGroup(t, st, primaryColor, isSel)
      const wx = toWorldX(t.layoutX ?? 500)
      const wz = toWorldZ(t.layoutY ?? 500)
      tg.position.set(wx, 0, wz)
      group.add(tg)
      if (beaconMesh) beacons.push(beaconMesh)

      const sess = sessionsByLabel.get(t.label.toLowerCase())
      labelTargets.push({
        id: t.id,
        label: t.label,
        pos: new THREE.Vector3(wx, 1.55, wz),
        total: sess?.totalInr,
        state: st,
        selected: isSel,
      })
    }

    animatorsRef.current = anims
    beaconMeshesRef.current = beacons
    tablePositionsRef.current = labelTargets
  }, [tables, props, sessionsByLabel, getTableState, primaryColor, selectedEntity])

  return (
    <div className="relative h-[520px] w-full overflow-hidden">
      <div
        ref={containerRef}
        className={cn(
          'h-full w-full',
          editMode && placingPropKind ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing',
        )}
      />

      {/* Crisp Google Maps style floating 3D projected table pins */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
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
                    : '#ffffff'
          const darkText = pin.state === 'available'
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
                borderColor: pin.selected ? '#111111' : darkText ? '#d8cfc5' : 'rgba(255,255,255,0.45)',
              }}
              className={cn(
                'pointer-events-auto absolute -translate-x-1/2 -translate-y-full rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-bold shadow-md transition-transform hover:scale-110',
                pin.selected && 'ring-2 ring-white',
              )}
            >
              {pin.label}
              {typeof pin.total === 'number' && pin.total > 0 ? (
                <span className="ml-1 opacity-90">{formatInr(pin.total)}</span>
              ) : null}
            </button>
          )
        })}
      </div>

      {/* Subtle navigation hint */}
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-white/85 px-3 py-1 text-[10.5px] font-medium text-ink/75 shadow-sm backdrop-blur-sm">
        {editMode && placingPropKind
          ? `Click on the floor to place ${placingPropKind}`
          : editMode
            ? 'Drag tables or decor to rearrange · Scroll to zoom'
            : 'Drag to rotate 360° · Right-drag to pan · Scroll to zoom'}
      </div>
    </div>
  )
}
