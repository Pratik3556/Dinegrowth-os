'use client'

import { useEffect, useState } from 'react'

const STORAGE_KEY = 'dg_sidebar_width'
const MIN_WIDTH = 190
const MAX_WIDTH = 360

export function useResizableSidebar(defaultWidth = 240) {
  const [width, setWidth] = useState(defaultWidth)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(STORAGE_KEY))
      if (Number.isFinite(saved) && saved >= MIN_WIDTH && saved <= MAX_WIDTH) {
        setWidth(saved)
      }
    } catch {
      // Ignore storage errors
    }
  }, [])

  function startResize(event: React.PointerEvent<HTMLDivElement>) {
    event.preventDefault()
    const startX = event.clientX
    const startWidth = width
    setDragging(true)
    const prevCursor = document.body.style.cursor
    const prevUserSelect = document.body.style.userSelect
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'

    function onMove(moveEvent: PointerEvent) {
      const next = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, startWidth + (moveEvent.clientX - startX)))
      setWidth(next)
    }

    function onUp(upEvent: PointerEvent) {
      const finalWidth = Math.min(
        MAX_WIDTH,
        Math.max(MIN_WIDTH, startWidth + (upEvent.clientX - startX)),
      )
      setWidth(finalWidth)
      setDragging(false)
      document.body.style.cursor = prevCursor
      document.body.style.userSelect = prevUserSelect
      try {
        window.localStorage.setItem(STORAGE_KEY, String(Math.round(finalWidth)))
      } catch {
        // Ignore storage errors
      }
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  function resetWidth() {
    setWidth(defaultWidth)
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      // Ignore storage errors
    }
  }

  return { width, dragging, startResize, resetWidth }
}

export function SidebarResizeHandle({
  dragging,
  onPointerDown,
  onDoubleClick,
}: {
  dragging: boolean
  onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void
  onDoubleClick: () => void
}) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize sidebar"
      title="Drag to resize · Double-click to reset"
      onPointerDown={onPointerDown}
      onDoubleClick={onDoubleClick}
      className={`group absolute inset-y-0 -right-1 z-40 hidden w-2.5 cursor-col-resize items-center justify-center lg:flex ${
        dragging ? 'bg-ink/10' : 'hover:bg-ink/5'
      }`}
    >
      <span
        className={`h-full w-[1.5px] transition-colors ${
          dragging ? 'bg-ink/45' : 'bg-transparent group-hover:bg-ink/25'
        }`}
      />
    </div>
  )
}
