'use client'

import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { DatePicker } from '@/components/ui/date-picker'
import { Modal } from '@/components/ui/modal'
import { SelectMenu } from '@/components/ui/select-menu'
import { WhatsAppIcon } from '@/components/ui/whatsapp-icon'
import { ActionButton } from '@/components/dashboard/action-button'
import { GUEST_TAGS, daysUntilAnnual, matchesSegment, type GuestSegmentKey } from '@/lib/guests'
import { deleteGuest, importGuestsCsv, saveGuest, type ImportResult } from '@/lib/actions/guests'
import { formatPhoneDisplay } from '@/lib/phone'
import { formatInr, relativeDays } from '@/lib/format'

export type GuestRow = {
  id: string
  name: string | null
  phone: string
  email: string | null
  birthday: string | null
  anniversary: string | null
  visitCount: number
  lastVisitAt: string | null
  tags: string[]
  marketingOptIn: boolean
  notes: string | null
  highParty: boolean
  liveTableStatus?: string | null
  isTableActive?: boolean
  dineInOrdersCount?: number
  dineInSpendInr?: number
}

type FilterKey = GuestSegmentKey | 'dining_now' | 'dine_in'
type SortKey = 'recent' | 'visits' | 'spend' | 'name'

const FILTER_PILLS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'dining_now', label: 'Dining now' },
  { key: 'dine_in', label: 'Dine-in' },
  { key: 'regulars', label: 'Regulars (2+)' },
  { key: 'birthdays', label: 'Birthdays' },
  { key: 'high_party', label: 'High-party' },
  { key: 'opted_in', label: 'Opted in' },
  { key: 'lapsed', label: 'Lapsed (30d+)' },
]

const SORT_OPTIONS = [
  { value: 'recent', label: 'Recently active' },
  { value: 'visits', label: 'Most visits' },
  { value: 'spend', label: 'Highest spend' },
  { value: 'name', label: 'Name (A–Z)' },
]

function matchesFilterKey(guest: GuestRow, key: FilterKey): boolean {
  if (key === 'all') return true
  if (key === 'dining_now') return Boolean(guest.isTableActive)
  if (key === 'dine_in') return (guest.dineInOrdersCount ?? 0) > 0
  return matchesSegment({ ...guest, lastVisitAt: guest.lastVisitAt ? new Date(guest.lastVisitAt) : null }, key)
}

function tenDigit(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  return digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits.slice(-10)
}

function initials(name: string | null, phone: string): string {
  if (!name) return phone.slice(-2)
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

function GuestDialog({ guest, onClose }: { guest?: GuestRow; onClose: () => void }) {
  const router = useRouter()
  const [name, setName] = useState(guest?.name ?? '')
  const [phone, setPhone] = useState(guest ? tenDigit(guest.phone) : '')
  const [email, setEmail] = useState(guest?.email ?? '')
  const [birthday, setBirthday] = useState(guest?.birthday ?? '')
  const [anniversary, setAnniversary] = useState(guest?.anniversary ?? '')
  const [notes, setNotes] = useState(guest?.notes ?? '')
  const [optIn, setOptIn] = useState(guest?.marketingOptIn ?? false)
  const [tags, setTags] = useState<string[]>(guest?.tags ?? [])
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  const allTags = useMemo(
    () => Array.from(new Set([...GUEST_TAGS, ...tags])),
    [tags],
  )

  function toggleTag(tag: string) {
    setTags((current) => (current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag]))
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    if (name.trim().length < 2) return setError('Enter the guest’s name.')
    if (!/^[6-9]\d{9}$/.test(phone)) return setError('Enter a valid 10-digit Indian mobile number.')

    startTransition(async () => {
      const result = await saveGuest({
        id: guest?.id,
        name,
        phone,
        email: email.trim() || undefined,
        birthday: birthday || '',
        anniversary: anniversary || '',
        tags,
        marketingOptIn: optIn,
        notes: notes.trim() || undefined,
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      router.refresh()
      onClose()
    })
  }

  return (
    <Modal
      title={guest ? 'Edit guest' : 'Add a guest'}
      subtitle="One profile per +91 number. Bookings, feedback and vouchers attach to it automatically."
      onClose={onClose}
    >
      <form onSubmit={submit} noValidate className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-semibold">Name</span>
            <input className="dg-input" value={name} onChange={(e) => setName(e.target.value)} autoFocus autoComplete="name" />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-semibold">Mobile number</span>
            <div className="flex items-center overflow-hidden rounded-xl border border-line bg-white focus-within:border-rose focus-within:ring-[3px] focus-within:ring-red/10">
              <span className="border-r border-line bg-paper px-3 py-2.5 text-[14px] text-muted">+91</span>
              <input
                className="min-w-0 flex-1 px-3 py-2.5 text-[15px] outline-none"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="98450 12345"
                aria-label="Mobile number"
              />
            </div>
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1.5 block text-[13px] font-semibold">
              Email <span className="font-normal text-muted">(optional)</span>
            </span>
            <input className="dg-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="guest@email.com" />
          </label>
          <div>
            <span className="mb-1.5 block text-[13px] font-semibold">
              Birthday <span className="font-normal text-muted">(optional)</span>
            </span>
            <DatePicker value={birthday} onChange={setBirthday} placeholder="Pick birthday" />
          </div>
          <div>
            <span className="mb-1.5 block text-[13px] font-semibold">
              Anniversary <span className="font-normal text-muted">(optional)</span>
            </span>
            <DatePicker value={anniversary} onChange={setAnniversary} placeholder="Pick anniversary" />
          </div>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-[13px] font-semibold">Tags</legend>
          <div className="flex flex-wrap gap-2">
            {allTags.map((tag) => (
              <button
                key={tag}
                type="button"
                aria-pressed={tags.includes(tag)}
                onClick={() => toggleTag(tag)}
                className={
                  tags.includes(tag)
                    ? 'rounded-full border border-red bg-red px-3 py-1.5 text-[12px] font-semibold text-white'
                    : 'rounded-full border border-line bg-white px-3 py-1.5 text-[12px] font-semibold hover:border-rose'
                }
              >
                {tag}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">
            Notes <span className="font-normal text-muted">(preferences, allergies, seating)</span>
          </span>
          <textarea className="dg-input min-h-20 resize-y" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
        </label>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-white p-3.5">
          <input type="checkbox" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} className="mt-0.5 size-4 accent-[#880e16]" />
          <span className="text-[13px] leading-snug text-muted">
            Guest has opted in to booking updates and offers on WhatsApp / email (DPDP consent).
          </span>
        </label>

        {error ? (
          <p role="alert" className="rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="dg-btn dg-btn-outline">
            Cancel
          </button>
          <button type="submit" disabled={pending} className="dg-btn dg-btn-primary">
            {pending ? 'Saving…' : guest ? 'Save guest' : 'Add guest'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function ImportDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter()
  const [csvText, setCsvText] = useState('')
  const [fileName, setFileName] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState<Extract<ImportResult, { ok: true }> | null>(null)
  const [pending, startTransition] = useTransition()

  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > 600_000) {
      setError('That file is larger than 600 KB. Split it into smaller files.')
      return
    }
    setFileName(file.name)
    setError('')
    setCsvText(await file.text())
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    setResult(null)
    startTransition(async () => {
      const response = await importGuestsCsv(csvText)
      if (!response.ok) {
        setError(response.error)
        return
      }
      setResult(response)
      router.refresh()
    })
  }

  return (
    <Modal
      title="Import guests from CSV"
      subtitle="Bring your existing customer list from Excel, your POS or a previous CRM."
      onClose={onClose}
    >
      {result ? (
        <div className="grid gap-4">
          <div role="status" className="rounded-xl border border-green-line bg-green px-4 py-3 text-[14px] font-semibold">
            Imported {result.imported} {result.imported === 1 ? 'guest' : 'guests'}
            {result.skipped > 0 ? ` · ${result.skipped} rows skipped` : ''}.
          </div>
          {result.sampleErrors.length > 0 ? (
            <div className="rounded-xl border border-peach-line bg-peach px-4 py-3 text-[13px]">
              <p className="font-semibold">Rows that were skipped:</p>
              <ul className="mt-1.5 list-inside list-disc space-y-1 text-muted">
                {result.sampleErrors.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          ) : null}
          <button type="button" onClick={onClose} className="dg-btn dg-btn-primary justify-self-end">
            Done
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          <div className="rounded-xl border border-line bg-white p-3.5 text-[13px] leading-relaxed text-muted">
            <p className="font-semibold text-ink">Supported columns</p>
            <p className="mt-1">
              <strong>Name, Phone, Email, Birthday, Anniversary, Tags, OptIn, Notes</strong>. Only Phone is
              required. Tags can be separated with <code>|</code> or <code>;</code>. Dates can be YYYY-MM-DD
              or DD/MM/YYYY. Up to 1,000 rows per file.
            </p>
            <p className="mt-2">
              Existing guests are matched by +91 number and enriched — never duplicated. Preference is to
              import only contacts who have consented to marketing.
            </p>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-[13px] font-semibold">Choose a CSV file</span>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={onFile}
              className="block w-full cursor-pointer rounded-xl border border-line bg-white p-2.5 text-[13px] file:mr-3 file:rounded-full file:border-0 file:bg-peach file:px-3.5 file:py-1.5 file:text-[12px] file:font-semibold file:text-ink"
            />
            {fileName ? <span className="mt-1.5 block text-[12px] text-muted">Loaded {fileName}</span> : null}
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[13px] font-semibold">Or paste CSV rows</span>
            <textarea
              className="dg-input min-h-32 resize-y font-mono text-[12px]"
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={'Name,Phone,Email,Birthday,Tags,OptIn\nAnanya Rao,9845011221,ananya@example.com,1992-04-12,Regular|Family,true'}
            />
          </label>

          {error ? (
            <p role="alert" className="rounded-xl border border-pink-line bg-pink px-3.5 py-2.5 text-[13px] font-medium">
              {error}
            </p>
          ) : null}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="dg-btn dg-btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={pending || csvText.trim().length === 0} className="dg-btn dg-btn-primary">
              {pending ? 'Importing…' : 'Import guests'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}

export function GuestsManager({
  guests,
  canWrite,
  canExport,
  exportUrl,
  todayIso,
}: {
  guests: GuestRow[]
  canWrite: boolean
  canExport: boolean
  exportUrl: string
  todayIso: string
}) {
  const [segment, setSegment] = useState<FilterKey>('all')
  const [sortBy, setSortBy] = useState<SortKey>('recent')
  const [query, setQuery] = useState('')
  const [visible, setVisible] = useState(50)
  const [guestDialog, setGuestDialog] = useState<{ guest?: GuestRow } | null>(null)
  const [selectedGuest, setSelectedGuest] = useState<GuestRow | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  const segCounts = useMemo(() => {
    const counts: Record<FilterKey, number> = {
      all: guests.length,
      dining_now: 0,
      dine_in: 0,
      regulars: 0,
      lapsed: 0,
      birthdays: 0,
      high_party: 0,
      opted_in: 0,
    }
    for (const guest of guests) {
      for (const pill of FILTER_PILLS) {
        if (pill.key === 'all') continue
        if (matchesFilterKey(guest, pill.key)) counts[pill.key]++
      }
    }
    return counts
  }, [guests])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const digits = needle.replace(/\D/g, '')
    return guests
      .filter((guest) => matchesFilterKey(guest, segment))
      .filter((guest) => {
        if (!needle) return true
        const haystack = `${guest.name ?? ''} ${guest.email ?? ''} ${guest.tags.join(' ')} ${guest.liveTableStatus ?? ''}`.toLowerCase()
        return haystack.includes(needle) || (digits.length >= 3 && guest.phone.includes(digits))
      })
      .sort((a, b) => {
        if (sortBy === 'visits') return b.visitCount - a.visitCount || (b.dineInSpendInr ?? 0) - (a.dineInSpendInr ?? 0)
        if (sortBy === 'spend') return (b.dineInSpendInr ?? 0) - (a.dineInSpendInr ?? 0) || b.visitCount - a.visitCount
        if (sortBy === 'name') return (a.name || a.phone).localeCompare(b.name || b.phone)
        const aTime = a.lastVisitAt ? new Date(a.lastVisitAt).getTime() : 0
        const bTime = b.lastVisitAt ? new Date(b.lastVisitAt).getTime() : 0
        return bTime - aTime || b.visitCount - a.visitCount
      })
  }, [guests, segment, sortBy, query])

  const hasActiveFilter = segment !== 'all' || query.trim() !== '' || sortBy !== 'recent'

  return (
    <div className="grid gap-3.5">
      {/* Compact filter pills */}
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Guest filters">
        {FILTER_PILLS.map((item) => {
          const active = segment === item.key
          const count = segCounts[item.key]
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSegment(item.key)
                setVisible(50)
              }}
              className={
                active
                  ? 'shrink-0 rounded-full border border-ink bg-ink px-3 py-1 text-[12px] font-semibold text-white transition-colors'
                  : 'shrink-0 rounded-full border border-line bg-white px-3 py-1 text-[12px] font-medium text-muted transition-colors hover:border-ink/40 hover:text-ink'
              }
            >
              {item.key === 'dining_now' && count > 0 ? <span className="mr-1 text-[#2a7a3b]">●</span> : null}
              {item.label}
              <span className={active ? 'ml-1.5 font-mono text-[11px] text-white/75' : 'ml-1.5 font-mono text-[11px] text-muted/80'}>
                {count}
              </span>
            </button>
          )
        })}
      </div>

      {/* Slim single-row toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-1 flex-wrap items-center gap-2 min-w-[240px]">
          <label className="relative block flex-1 min-w-[190px] max-w-xs">
            <span className="sr-only">Search guests by name, phone, email or tag</span>
            <input
              className="dg-input py-1.5 pl-8 text-[13px]"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, phone, email…"
            />
            <svg viewBox="0 0 16 16" className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" aria-hidden="true">
              <circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <path d="M10.6 10.6L14 14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </label>
          <div className="w-40 shrink-0">
            <SelectMenu
              options={SORT_OPTIONS}
              defaultValue={sortBy}
              onChange={(v) => setSortBy(v as SortKey)}
              className="text-[13px]"
            />
          </div>
          {hasActiveFilter ? (
            <button
              type="button"
              onClick={() => {
                setSegment('all')
                setSortBy('recent')
                setQuery('')
              }}
              className="text-[12px] font-semibold text-red hover:underline underline-offset-4"
            >
              Reset
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11.5px] text-muted">
            {filtered.length}/{guests.length}
          </span>
          {canExport ? (
            <a href={exportUrl} className="dg-btn dg-btn-outline dg-btn-sm">
              Export
            </a>
          ) : null}
          {canWrite ? (
            <>
              <button type="button" onClick={() => setImportOpen(true)} className="dg-btn dg-btn-outline dg-btn-sm">
                Import
              </button>
              <button type="button" onClick={() => setGuestDialog({})} className="dg-btn dg-btn-primary dg-btn-sm">
                + Add guest
              </button>
            </>
          ) : null}
        </div>
      </div>

      {!canWrite ? (
        <p className="rounded-2xl border border-peach-line bg-peach px-4 py-3 text-[13px]">
          Your role can view guests but cannot edit them or export the guest book.
        </p>
      ) : !canExport ? (
        <p className="rounded-2xl border border-peach-line bg-peach px-4 py-3 text-[13px]">
          CSV export is part of Growth partnership. Upgrade in Billing to download your full guest list.
        </p>
      ) : null}

      {filtered.length === 0 ? (
        <div className="dg-card p-8 text-center">
          <h2 className="text-[22px]">{guests.length === 0 ? 'Your guest book starts with the next booking' : 'No guests match this view'}</h2>
          <p className="mx-auto mt-2 max-w-md text-[14px] text-muted">
            {guests.length === 0
              ? canWrite
                ? 'Guests are added automatically on every booking and feedback submission — or import your existing customer list.'
                : 'No guests captured yet.'
              : 'Try clearing the search or switching to another segment.'}
          </p>
          {guests.length === 0 && canWrite ? (
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => setImportOpen(true)} className="dg-btn dg-btn-primary">
                Import a CSV
              </button>
              <button type="button" onClick={() => setGuestDialog({})} className="dg-btn dg-btn-outline">
                Add one guest
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          <div className="no-scrollbar overflow-x-auto">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-line bg-paper/70 text-[10px] font-semibold uppercase tracking-[0.09em] text-muted">
                  <th className="py-2 pl-4 pr-3 text-left font-semibold">Guest</th>
                  <th className="px-3 py-2 text-left font-semibold">Phone</th>
                  <th className="hidden px-3 py-2 text-left font-semibold lg:table-cell">Email</th>
                  <th className="px-3 py-2 text-left font-semibold">Status</th>
                  <th className="px-3 py-2 text-right font-semibold">Visits</th>
                  <th className="hidden px-3 py-2 text-right font-semibold sm:table-cell">Orders</th>
                  <th className="px-3 py-2 text-right font-semibold">Spend</th>
                  <th className="py-2 pl-3 pr-4 text-right font-semibold">Last seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efeae3]">
                {filtered.slice(0, visible).map((guest) => {
                  const birthdayDays = daysUntilAnnual(guest.birthday, todayIso)
                  const birthdaySoon = birthdayDays !== null && birthdayDays <= 7
                  return (
                    <tr
                      key={guest.id}
                      onClick={() => setSelectedGuest(guest)}
                      className="h-11 cursor-pointer transition-colors hover:bg-[#faf8f5]"
                    >
                      <td className="whitespace-nowrap py-2 pl-4 pr-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-stone text-[10px] font-bold uppercase text-ink">
                            {initials(guest.name, guest.phone)}
                          </span>
                          <span className="max-w-[180px] truncate font-medium text-ink">
                            {guest.name || 'Unnamed guest'}
                          </span>
                          {birthdaySoon ? (
                            <span className="rounded bg-pink px-1.5 py-0.5 text-[9.5px] font-bold">
                              {birthdayDays === 0 ? 'Bday' : `${birthdayDays}d`}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-[12px] text-ink/85 tabular-nums">
                        {formatPhoneDisplay(guest.phone)}
                      </td>
                      <td className="hidden max-w-[200px] truncate whitespace-nowrap px-3 py-2 text-[12px] text-muted lg:table-cell">
                        {guest.email || '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        {guest.liveTableStatus ? (
                          <span
                            className={
                              guest.isTableActive
                                ? 'inline-flex items-center gap-1 rounded-full border border-[#b9d4b7] bg-[#f2f8f1] px-2 py-0.5 text-[11px] font-semibold text-[#224d28]'
                                : 'inline-flex items-center rounded-full border border-line bg-paper px-2 py-0.5 text-[11px] font-medium text-muted'
                            }
                          >
                            {guest.isTableActive ? <span className="size-1.5 rounded-full bg-[#2a7a3b]" /> : null}
                            {guest.liveTableStatus.replace(/^Last:\s*/i, '')}
                          </span>
                        ) : (
                          <span className="text-[12px] text-muted/60">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-[12.5px] font-semibold text-ink tabular-nums">
                        {guest.visitCount}
                      </td>
                      <td className="hidden whitespace-nowrap px-3 py-2 text-right font-mono text-[12px] text-muted tabular-nums sm:table-cell">
                        {guest.dineInOrdersCount ? guest.dineInOrdersCount : '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-[12.5px] font-medium text-ink tabular-nums">
                        {(guest.dineInSpendInr ?? 0) > 0 ? formatInr(guest.dineInSpendInr ?? 0) : '—'}
                      </td>
                      <td className="whitespace-nowrap py-2 pl-3 pr-4 text-right text-[12px] text-muted">
                        {relativeDays(guest.lastVisitAt)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {filtered.length > visible ? (
        <button type="button" onClick={() => setVisible((n) => n + 40)} className="dg-btn dg-btn-outline justify-self-center">
          Show more guests ({filtered.length - visible} left)
        </button>
      ) : null}

      {selectedGuest ? (
        <Modal
          eyebrow="Guest profile"
          title={selectedGuest.name || 'Unnamed guest'}
          subtitle={formatPhoneDisplay(selectedGuest.phone)}
          onClose={() => setSelectedGuest(null)}
          widthClass="max-w-md"
        >
          <div className="grid gap-4">
            {selectedGuest.liveTableStatus ? (
              <div
                className={
                  selectedGuest.isTableActive
                    ? 'rounded-xl border border-[#cde0cc] bg-[#f3f8f2] px-3.5 py-2.5 text-[13px] font-semibold text-[#224d28]'
                    : 'rounded-xl border border-line bg-paper px-3.5 py-2.5 text-[13px] text-muted'
                }
              >
                {selectedGuest.isTableActive ? '● ' : ''}
                {selectedGuest.liveTableStatus}
              </div>
            ) : null}

            <dl className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl border border-line bg-paper/70 p-3">
                <dt className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Visits</dt>
                <dd className="mt-1 font-mono text-[18px] font-bold text-ink">{selectedGuest.visitCount}</dd>
              </div>
              <div className="rounded-xl border border-line bg-paper/70 p-3">
                <dt className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Orders</dt>
                <dd className="mt-1 font-mono text-[18px] font-bold text-ink">{selectedGuest.dineInOrdersCount ?? 0}</dd>
              </div>
              <div className="rounded-xl border border-line bg-paper/70 p-3">
                <dt className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">Spend</dt>
                <dd className="mt-1 font-mono text-[15px] font-bold text-ink">{formatInr(selectedGuest.dineInSpendInr ?? 0)}</dd>
              </div>
            </dl>

            <div className="grid gap-2 rounded-xl border border-line p-3.5 text-[13px]">
              <div className="flex justify-between gap-2">
                <span className="text-muted">Phone</span>
                <a href={`tel:${selectedGuest.phone}`} className="font-mono font-semibold hover:text-red">
                  {formatPhoneDisplay(selectedGuest.phone)}
                </a>
              </div>
              {selectedGuest.email ? (
                <div className="flex justify-between gap-2">
                  <span className="text-muted">Email</span>
                  <span className="truncate font-medium text-ink">{selectedGuest.email}</span>
                </div>
              ) : null}
              <div className="flex justify-between gap-2">
                <span className="text-muted">Last seen</span>
                <span className="font-medium text-ink">{relativeDays(selectedGuest.lastVisitAt)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted">Marketing</span>
                <span className="font-medium text-ink">
                  {selectedGuest.marketingOptIn ? 'Opted in' : 'Not opted in'}
                </span>
              </div>
              {selectedGuest.birthday ? (
                <div className="flex justify-between gap-2">
                  <span className="text-muted">Birthday</span>
                  <span className="font-mono text-ink">{selectedGuest.birthday}</span>
                </div>
              ) : null}
              {selectedGuest.anniversary ? (
                <div className="flex justify-between gap-2">
                  <span className="text-muted">Anniversary</span>
                  <span className="font-mono text-ink">{selectedGuest.anniversary}</span>
                </div>
              ) : null}
            </div>

            {selectedGuest.tags.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {selectedGuest.tags.map((tag) => (
                  <span key={tag} className="dg-chip bg-paper text-[11.5px]">
                    {tag}
                  </span>
                ))}
              </div>
            ) : null}

            {selectedGuest.notes ? (
              <p className="rounded-xl bg-paper px-3.5 py-2.5 text-[12.5px] leading-relaxed text-muted">
                {selectedGuest.notes}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
              <div className="flex gap-2">
                <a href={`tel:${selectedGuest.phone}`} className="dg-btn dg-btn-outline dg-btn-sm">
                  Call
                </a>
                <a
                  href={`https://wa.me/${selectedGuest.phone.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dg-btn dg-btn-outline dg-btn-sm"
                >
                  <WhatsAppIcon className="size-3.5" />
                  WhatsApp
                </a>
              </div>
              {canWrite ? (
                <div className="flex gap-2">
                  <ActionButton
                    action={deleteGuest.bind(null, selectedGuest.id)}
                    label="Delete"
                    pendingLabel="…"
                    confirmText={`Delete ${selectedGuest.name || selectedGuest.phone} from the guest book?`}
                    className="rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-muted hover:border-red hover:text-red"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const g = selectedGuest
                      setSelectedGuest(null)
                      setGuestDialog({ guest: g })
                    }}
                    className="dg-btn dg-btn-primary dg-btn-sm"
                  >
                    Edit guest
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </Modal>
      ) : null}

      {guestDialog ? <GuestDialog guest={guestDialog.guest} onClose={() => setGuestDialog(null)} /> : null}
      {importOpen ? <ImportDialog onClose={() => setImportOpen(false)} /> : null}
    </div>
  )
}
