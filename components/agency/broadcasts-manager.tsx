'use client'

import { useState } from 'react'
import { Megaphone, Plus, Trash2 } from 'lucide-react'
import { Modal } from '@/components/ui/modal'
import { SelectMenu } from '@/components/ui/select-menu'
import { formatDateTimeIST } from '@/lib/format'
import { cn } from '@/lib/utils'

type Broadcast = {
  id: string
  title: string
  message: string
  tone: string
  target: string
  isActive: boolean
  expiresAt: string | null
  createdAt: string
}

export function AgencyBroadcastsManager({
  initialBroadcasts,
  primaryColor,
}: {
  initialBroadcasts: Broadcast[]
  primaryColor: string
}) {
  const [items, setItems] = useState(initialBroadcasts)
  const [showCreate, setShowCreate] = useState(false)
  const [form, setForm] = useState({
    title: '',
    message: '',
    tone: 'info',
    target: 'all',
    expiresAt: '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/agency/broadcasts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...form,
          expiresAt: form.expiresAt ? `${form.expiresAt}T23:59:59+05:30` : null,
        }),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string; broadcast?: Broadcast }
      if (!res.ok || !json.ok || !json.broadcast) {
        setError(json.error ?? 'Could not create broadcast.')
        return
      }
      setItems((prev) => [json.broadcast!, ...prev])
      setForm({ title: '', message: '', tone: 'info', target: 'all', expiresAt: '' })
      setShowCreate(false)
    } catch {
      setError('Network error.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(item: Broadcast) {
    const res = await fetch('/api/agency/broadcasts', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: item.id, isActive: !item.isActive }),
    })
    if (res.ok) {
      setItems((prev) =>
        prev.map((b) => (b.id === item.id ? { ...b, isActive: !b.isActive } : b)),
      )
    }
  }

  async function remove(id: string) {
    const res = await fetch('/api/agency/broadcasts', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id }),
    })
    if (res.ok) {
      setItems((prev) => prev.filter((b) => b.id !== id))
    }
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-[19px] font-semibold tracking-tight text-ink">Broadcasts</h1>
          <p className="text-[12.5px] text-muted">
            Push clean in-app notice banners to all client dashboards, active outlets, or trials.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null)
            setShowCreate(true)
          }}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90"
          style={{ backgroundColor: primaryColor }}
        >
          <Plus className="size-4" aria-hidden="true" />
          New Broadcast
        </button>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-white px-6 py-14 text-center">
          <Megaphone className="size-6 text-muted" aria-hidden="true" />
          <p className="mt-2 text-[13.5px] font-medium text-ink">No broadcasts yet</p>
          <p className="mt-0.5 text-[12px] text-muted">
            Share feature updates, maintenance notices, or renewal reminders right inside client
            dashboards.
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-3 rounded-xl border border-line bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'size-2 rounded-full',
                      item.tone === 'warning'
                        ? 'bg-amber-500'
                        : item.tone === 'success'
                          ? 'bg-[#2a7a3b]'
                          : 'bg-[#1b3b6f]',
                    )}
                  />
                  <p className="text-[13.5px] font-semibold text-ink">{item.title}</p>
                  <span className="rounded bg-paper px-2 py-0.5 text-[10.5px] font-medium capitalize text-muted">
                    {item.target === 'all' ? 'All outlets' : `${item.target} only`}
                  </span>
                  <span
                    className={cn(
                      'text-[11px] font-medium',
                      item.isActive ? 'text-[#1f6a32]' : 'text-muted',
                    )}
                  >
                    {item.isActive ? 'Live' : 'Paused'}
                  </span>
                </div>
                <p className="mt-1 text-[12.5px] text-muted">{item.message}</p>
                <p className="mt-1 text-[11px] text-muted/80">
                  Created {formatDateTimeIST(item.createdAt)}
                  {item.expiresAt ? ` · Expires ${formatDateTimeIST(item.expiresAt)}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleActive(item)}
                  className="inline-flex h-8 items-center rounded-md border border-line bg-white px-2.5 text-[12px] font-medium text-ink hover:border-ink/30"
                >
                  {item.isActive ? 'Pause' : 'Publish'}
                </button>
                <button
                  type="button"
                  onClick={() => remove(item.id)}
                  className="inline-flex size-8 items-center justify-center rounded-md border border-line text-muted hover:border-red/30 hover:text-red"
                  aria-label="Delete broadcast"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate ? (
        <Modal
          title="New broadcast banner"
          subtitle="Appears cleanly at the top of matching restaurant dashboards. Clients can dismiss it."
          onClose={() => setShowCreate(false)}
          widthClass="max-w-lg"
        >
          <form onSubmit={handleCreate} className="grid gap-3.5">
            <label className="grid gap-1">
              <span className="text-[12px] font-medium text-ink">Title *</span>
              <input
                required
                maxLength={80}
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="New QR Studio update"
                className="dg-input"
              />
            </label>
            <label className="grid gap-1">
              <span className="text-[12px] font-medium text-ink">Message *</span>
              <textarea
                required
                maxLength={280}
                rows={3}
                value={form.message}
                onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                placeholder="You can now customize QR colors with our new color picker and download bulk ZIPs."
                className="dg-input min-h-[80px] py-2"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <SelectMenu
                label="Tone"
                defaultValue={form.tone}
                onChange={(v) => setForm((f) => ({ ...f, tone: v }))}
                options={[
                  { value: 'info', label: 'Info (Blue)' },
                  { value: 'success', label: 'Update (Green)' },
                  { value: 'warning', label: 'Notice (Amber)' },
                ]}
              />
              <SelectMenu
                label="Audience"
                defaultValue={form.target}
                onChange={(v) => setForm((f) => ({ ...f, target: v }))}
                options={[
                  { value: 'all', label: 'All outlets' },
                  { value: 'active', label: 'Active only' },
                  { value: 'trial', label: 'Trial only' },
                ]}
              />
              <label className="grid gap-1">
                <span className="text-[13px] font-semibold text-ink">Expires</span>
                <input
                  type="date"
                  value={form.expiresAt}
                  onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))}
                  className="dg-input"
                />
              </label>
            </div>
            {error ? <p className="text-[12px] text-red">{error}</p> : null}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="dg-btn dg-btn-outline dg-btn-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-9 items-center rounded-lg px-4 text-[12.5px] font-medium text-white disabled:opacity-50"
                style={{ backgroundColor: primaryColor }}
              >
                {saving ? 'Publishing…' : 'Publish'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  )
}
