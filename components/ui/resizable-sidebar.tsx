'use client'

import { useEffect, useState } from 'react'

const WIDTH_KEY = 'dg_sidebar_width'
const COLLAPSED_KEY = 'dg_sidebar_collapsed'
const MIN_WIDTH = 200
const MAX_WIDTH = 340
export const COLLAPSED_SIDEBAR_WIDTH = 64

export function useResizableSidebar(defaultWidth = 236) {
  const [width, setWidth] = useState(defaultWidth)
  const [collapsed, setCollapsed] = useState(false)
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    try {
      const savedWidth = Number(window.localStorage.getItem(WIDTH_KEY))
      if (Number.isFinite(savedWidth) && savedWidth >= MIN_WIDTH && savedWidth <= MAX_WIDTH) {
        setWidth(savedWidth)
      }
      if (window.localStorage.getItem(COLLAPSED_KEY) === '1') {
        setCollapsed(true)
      }
    } catch {
      // Ignore storage errors
    }
  }, [])

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0')
      } catch {
        // Ignore storage errors
      }
      return next
    })
  }

  function startResize(event: React.PointerEvent<HTMLDivElement>) {
    if (collapsed) return
    event.preventDefault()
    const startX = event.clientX
    const startWidth = width
    setDragging(true)
    const prevCursor = document.body.style.cursor
    const prevUserSelect = document.body.style.userSelect
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'

    function onMove(moveEvent: PointerEvent) {
      const raw = startWidth + (moveEvent.clientX - startX)
      if (raw < 140) {
        setCollapsed(true)
        return
      }
      setCollapsed(false)
      setWidth(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, raw)))
    }

    function onUp(upEvent: PointerEvent) {
      const raw = startWidth + (upEvent.clientX - startX)
      setDragging(false)
      document.body.style.cursor = prevCursor
      document.body.style.userSelect = prevUserSelect
      if (raw < 140) {
        setCollapsed(true)
        try {
          window.localStorage.setItem(COLLAPSED_KEY, '1')
        } catch {
          // ignore
        }
      } else {
        const finalWidth = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, raw))
        setCollapsed(false)
        setWidth(finalWidth)
        try {
          window.localStorage.setItem(COLLAPSED_KEY, '0')
          window.localStorage.setItem(WIDTH_KEY, String(Math.round(finalWidth)))
        } catch {
          // ignore
        }
      }
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  function resetWidth() {
    setCollapsed(false)
    setWidth(defaultWidth)
    try {
      window.localStorage.removeItem(WIDTH_KEY)
      window.localStorage.setItem(COLLAPSED_KEY, '0')
    } catch {
      // ignore
    }
  }

  const effectiveWidth = collapsed ? COLLAPSED_SIDEBAR_WIDTH : width

  return {
    width: effectiveWidth,
    expandedWidth: width,
    collapsed,
    toggleCollapsed,
    dragging,
    startResize,
    resetWidth,
  }
}

export function SidebarResizeHandle({
  collapsed,
  dragging,
  onPointerDown,
  onDoubleClick,
}: {
  collapsed?: boolean
  dragging: boolean
  onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void
  onDoubleClick: () => void
}) {
  if (collapsed) return null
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
