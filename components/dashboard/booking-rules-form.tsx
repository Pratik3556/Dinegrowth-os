'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { SelectMenu } from '@/components/ui/select-menu'
import { updateBookingSettings } from '@/lib/actions/bookings'

type Window = { name: string; start: string; end: string }

const INTERVAL_OPTIONS = [
  { value: '15', label: 'Every 15 minutes' },
  { value: '30', label: 'Every 30 minutes' },
  { value: '45', label: 'Every 45 minutes' },
  { value: '60', label: 'Every 60 minutes' },
]

export function BookingRulesForm({
  initial,
}: {
  initial: {
    slotIntervalMinutes: number
    maxCoversPerSlot: number
    minPartySize: number
    maxPartySize: number
    advanceDays: number
    serviceWindows: Window[]
    blackoutDates: string[]
  }
}) {
  const router = useRouter()
  const [interval, setIntervalValue] = useState(String(initial.slotIntervalMinutes))
  const [maxCovers, setMaxCovers] = useState(String(initial.maxCoversPerSlot))
  const [minParty, setMinParty] = useState(String(initial.minPartySize))
  const [maxParty, setMaxParty] = useState(String(initial.maxPartySize))
  const [advanceDays, setAdvanceDays] = useState(String(initial.advanceDays))
  const [windows, setWindows] = useState<Window[]>(
    initial.serviceWindows.length > 0
      ? initial.serviceWindows
      : [{ name: 'Dinner', start: '19:00', end: '23:00' }],
  )
  const [blackoutText, setBlackoutText] = useState(initial.blackoutDates.join(', '))
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [pending, startTransition] = useTransition()

  function updateWindow(index: number, patch: Partial<Window>) {
    setWindows((current) => current.map((w, i) => (i === index ? { ...w, ...patch } : w)))
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    setSaved(false)

    const blackoutDates = Array.from(
      new Set(
        blackoutText
          .split(/[\s,;]+/)
          .map((value) => value.trim())
          .filter(Boolean),
      ),
    )
    const invalidDate = blackoutDates.find((value) => !/^\d{4}-\d{2}-\d{2}$/.test(value))
    if (invalidDate) {
      setError(`“${invalidDate}” is not a date. Use YYYY-MM-DD, e.g. 2026-01-14.`)
      return
    }

    startTransition(async () => {
      const result = await updateBookingSettings({
        slotIntervalMinutes: Number(interval),
        maxCoversPerSlot: Number(maxCovers),
        minPartySize: Number(minParty),
        maxPartySize: Number(maxParty),
        advanceDays: Number(advanceDays),
        autoConfirm: true,
        serviceWindows: windows,
        blackoutDates,
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setSaved(true)
      router.refresh()
    })
  }

  const inputClass = 'dg-input'

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <div>
        <h3 className="text-[19px]">Service windows</h3>
        <p className="mt-1 text-[13px] text-muted">
          Guests can only book slots inside these windows. Slots are generated every{' '}
          {Number(interval)} minutes.
        </p>
        <ul className="mt-3 grid gap-2">
          {windows.map((window, index) => (
            <li
              key={index}
              className="grid gap-2 rounded-2xl border border-line bg-paper p-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end"
            >
              <label className="block">
                <span className="mb-1 block text-[12px] font-semibold text-muted">Name</span>
                <input
                  className={inputClass}
                  value={window.name}
                  onChange={(e) => updateWindow(index, { name: e.target.value })}
                  placeholder="Dinner"
                  maxLength={24}
                  aria-label={`Service window ${index + 1} name`}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[12px] font-semibold text-muted">First slot</span>
                <input
                  className={inputClass}
                  type="time"
                  value={window.start}
                  onChange={(e) => updateWindow(index, { start: e.target.value })}
                  aria-label={`Service window ${index + 1} start`}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[12px] font-semibold text-muted">Last seating</span>
                <input
                  className={inputClass}
                  type="time"
                  value={window.end}
                  onChange={(e) => updateWindow(index, { end: e.target.value })}
                  aria-label={`Service window ${index + 1} end`}
                />
              </label>
              <button
                type="button"
                onClick={() => setWindows((current) => current.filter((_, i) => i !== index))}
                disabled={windows.length <= 1}
                className="dg-btn dg-btn-outline dg-btn-sm"
                aria-label={`Remove ${window.name || 'window'}`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
        {windows.length < 4 ? (
          <button
            type="button"
            onClick={() =>
              setWindows((current) => [
                ...current,
                {
                  name: current.length === 1 ? 'Dinner' : `Window ${current.length + 1}`,
                  start: '19:00',
                  end: '23:00',
                },
              ])
            }
            className="dg-btn dg-btn-outline dg-btn-sm mt-3"
          >
            Add another window
          </button>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <SelectMenu
          label="Slot interval"
          options={INTERVAL_OPTIONS}
          defaultValue={INTERVAL_OPTIONS.some((o) => o.value === interval) ? interval : '30'}
          onChange={setIntervalValue}
        />
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Max covers per slot</span>
          <input
            className={inputClass}
            inputMode="numeric"
            value={maxCovers}
            onChange={(e) => setMaxCovers(e.target.value.replace(/\D/g, '').slice(0, 3))}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Advance booking window (days)</span>
          <input
            className={inputClass}
            inputMode="numeric"
            value={advanceDays}
            onChange={(e) => setAdvanceDays(e.target.value.replace(/\D/g, '').slice(0, 3))}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Minimum party size</span>
          <input
            className={inputClass}
            inputMode="numeric"
            value={minParty}
            onChange={(e) => setMinParty(e.target.value.replace(/\D/g, '').slice(0, 2))}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Maximum party size online</span>
          <input
            className={inputClass}
            inputMode="numeric"
            value={maxParty}
            onChange={(e) => setMaxParty(e.target.value.replace(/\D/g, '').slice(0, 2))}
          />
        </label>
        <label className="block sm:col-span-2 lg:col-span-3">
          <span className="mb-1.5 block text-[13px] font-semibold">
            Blackout dates <span className="font-normal text-muted">(YYYY-MM-DD, comma separated)</span>
          </span>
          <input
            className={inputClass}
            value={blackoutText}
            onChange={(e) => setBlackoutText(e.target.value)}
            placeholder="2026-01-14, 2026-01-26"
          />
        </label>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="rounded-xl border border-green-line bg-green px-3.5 py-2.5 text-[13px] font-semibold">
          Booking rules saved — the public page is already using them.
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="dg-btn dg-btn-primary">
          {pending ? 'Saving rules…' : 'Save booking rules'}
        </button>
        <span className="text-[12px] text-muted">Larger groups are routed to the enquiry form.</span>
      </div>
    </form>
  )
}
