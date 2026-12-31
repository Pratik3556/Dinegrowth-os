'use client'

import { useId } from 'react'
import { cn } from '@/lib/utils'

/**
 * Official-style WhatsApp green bubble SVG icon with scoped gradient ID so multiple
 * instances render cleanly on the same page.
 */
export function WhatsAppIcon({ className }: { className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const gradId = `wa-grad-${uid}`
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      role="img"
      aria-label="WhatsApp"
      className={cn('size-4 shrink-0', className)}
    >
      <title>WhatsApp</title>
      <defs>
        <linearGradient id={gradId} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#57D163" />
          <stop offset="100%" stopColor="#23B33A" />
        </linearGradient>
      </defs>
      {/* Outer White Border */}
      <path
        fill="#FFFFFF"
        d="M12.03 2C6.507 2 2.025 6.481 2.023 12.004c-.001 1.763.459 3.485 1.335 5.002L2 22l5.121-1.343a9.974 9.974 0 0 0 4.905 1.249h.004c5.522 0 10.004-4.481 10.006-10.004A9.972 9.972 0 0 0 19.106 4.93 9.97 9.97 0 0 0 12.03 2z"
      />
      {/* Green Speech Bubble Fill */}
      <path
        fill={`url(#${gradId})`}
        d="M12.03 3.688c-4.59 0-8.321 3.731-8.323 8.316-.001 1.568.436 3.095 1.264 4.418l.197.313-.836 3.053 3.132-.821.302.179a8.293 8.293 0 0 0 4.26 1.175h.004c4.588 0 8.32-3.732 8.322-8.318a8.266 8.266 0 0 0-2.437-5.881 8.265 8.265 0 0 0-5.885-2.434z"
      />
      {/* White Phone Handset */}
      <path
        fill="#FFFFFF"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M9.527 7.82c-.187-.415-.383-.424-.561-.431-.145-.006-.312-.006-.478-.006s-.437.062-.665.312c-.229.25-.873.853-.873 2.08s.894 2.413 1.019 2.58c.125.166 1.726 2.766 4.262 3.767 2.108.832 2.537.666 2.995.624.457-.041 1.476-.603 1.684-1.186.208-.582.208-1.082.146-1.186-.063-.104-.229-.166-.479-.291-.249-.125-1.476-.728-1.705-.811-.229-.083-.395-.125-.561.125-.167.25-.645.811-.791.978-.145.166-.291.187-.541.062-.249-.125-1.053-.388-2.006-1.238-.742-.661-1.242-1.478-1.388-1.728-.145-.25-.015-.385.109-.509.112-.112.25-.291.374-.437.125-.145.167-.25.25-.416.083-.166.042-.312-.021-.437-.062-.125-.547-1.356-.769-1.852z"
      />
    </svg>
  )
}
