'use client'

import { useState } from 'react'
import { CheckCircle2, Copy, Loader2, Plus, Trash2 } from 'lucide-react'
import { Modal } from '@/components/ui/modal'
import { SelectMenu } from '@/components/ui/select-menu'
import { formatDateTimeIST } from '@/lib/format'

type SnapshotRow = {
  id: string
  name: string
  description: string | null
  category: string
  categoriesCount: number
  itemsCount: number
  createdAt: string
}

type OutletOption = { id: string; name: string }

export function AgencySnapshotsManager({
  initialSnapshots,
  outlets,
  primaryColor,
}: {
  initialSnapshots: SnapshotRow[]
  outlets: OutletOption[]
  primaryColor: string
}) {
  const [snapshots, setSnapshots] = useState(initialSnapshots)
  const [showCreate, setShowCreate] = useState(false)
  const [applyTarget, setApplyTarget] = useState<SnapshotRow | null>(null)
  const [targetOutletId, setTargetOutletId] = useState(outlets[0]?.id ?? '')

  const [sourceId, setSourceId] = useState(outlets[0]?.id ?? '')
  const [name, setName] = useState('')
  const [category, setCategory] = useState('Cafe')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  async function refresh() {
    const res = await fetch('/api/agency/snapshots')
    if (res.ok) {
      const json = (await res.json()) as { ok?: boolean; snapshots?: SnapshotRow[] }
      if (json.snapshots) setSnapshots(json.snapshots)
    }
  }

  async function createSnapshot(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    try {
      const res = await fetch('/api/agency/snapshots', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sourceRestaurantId: sourceId, name, category, description }),
      })
      const json = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok || !json.ok) {
        setMsg({ kind: 'err', text: json.error ?? 'Could not save snapshot.' })
        return
      }
      setShowCreate(false)
      setName('')
      setDescription('')
      setMsg({ kind: 'ok', text: `Snapshot "${name}" saved.` })
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  async function applySnapshot() {
    if (!applyTarget || !targetOutletId) return
    setBusy(true)
    setMsg(null)
    try {
      const res = await fetch('/api/agency/snapshots', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          snapshotId: applyTarget.id,
          targetRestaurantId: targetOutletId,
          applyBranding: true,
          applyMenu: true,
        }),
      })
      const json = (await res.json()) as {
        ok?: boolean
        error?: string
        addedCategories?: number
        addedItems?: number
      }
      if (!res.ok || !json.ok) {
        setMsg({ kind: 'err', text: json.error ?? 'Could not clone snapshot.' })
        return
      }
      setApplyTarget(null)
      setMsg({
        kind: 'ok',
        text: `Cloned ${json.addedCategories ?? 0} categories & ${json.addedItems ?? 0} dishes.`,
      })
    } finally {
      setBusy(false)
    }
  }

  async function removeSnapshot(id: string) {
    const res = await fetch('/api/agency/snapshots', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id }),
    })
    if (res.ok) setSnapshots((prev) => prev.filter((s) => s.id !== id))
  }

  return (
    <div className="grid w-full min-w-0 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Snapshots (Starter Templates)</h2>
          <p className="text-[12px] text-muted">
            Save any restaurant&apos;s menu, modifiers, schedule &amp; branding and clone onto new outlets in 1 click.
          </p>
        </div>
        {outlets.length > 0 ? (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex h-8.5 items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium text-white"
            style={{ backgroundColor: primaryColor }}
          >
            <Plus className="size-3.5" />
            Save Snapshot
          </button>
        ) : null}
      </div>

      {msg ? (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-[12px] font-medium ${
            msg.kind === 'ok'
              ? 'border-[#b9dfc1] bg-[#edf7ef] text-[#1f6a32]'
              : 'border-red/25 bg-red/[0.06] text-red'
          }`}
        >
          <CheckCircle2 className="size-4 shrink-0" />
          {msg.text}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-line bg-white">
        <table className="w-full table-fixed border-collapse text-left">
          <thead>
            <tr className="border-b border-line bg-[#faf8f5] text-[10.5px] font-medium text-muted">
              <th className="w-[34%] px-4 py-2">Snapshot</th>
              <th className="hidden w-[16%] px-2.5 py-2 sm:table-cell">Category</th>
              <th className="w-[24%] px-2.5 py-2">Contents</th>
              <th className="hidden w-[18%] px-2.5 py-2 md:table-cell">Saved</th>
              <th className="w-[42%] px-4 py-2 text-right sm:w-[20%]">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/70 text-[12px]">
            {snapshots.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted">
                  No snapshots saved yet. Save one from any existing restaurant outlet.
                </td>
              </tr>
            ) : (
              snapshots.map((s) => (
                <tr key={s.id} className="h-11 hover:bg-paper/45">
                  <td className="truncate px-4 py-2 font-medium text-ink" title={s.description ?? s.name}>
                    {s.name}
                  </td>
                  <td className="hidden truncate px-2.5 py-2 text-muted sm:table-cell">
                    {s.category}
                  </td>
                  <td className="truncate px-2.5 py-2 text-muted tabular-nums">
                    {s.categoriesCount} cat · {s.itemsCount} dishes
                  </td>
                  <td className="hidden truncate px-2.5 py-2 text-muted md:table-cell">
                    {formatDateTimeIST(s.createdAt)}
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setTargetOutletId(outlets[0]?.id ?? '')
                          setApplyTarget(s)
                        }}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-white px-2 text-[11px] font-medium text-ink hover:border-ink/30"
                      >
                        <Copy className="size-3" />
                        Clone
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSnapshot(s.id)}
                        className="inline-flex size-7 items-center justify-center rounded-md border border-line bg-white text-muted hover:text-red"
                        aria-label="Delete snapshot"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showCreate ? (
        <Modal title="Save Outlet Snapshot" onClose={() => setShowCreate(false)} widthClass="max-w-md">
          <form onSubmit={createSnapshot} className="grid gap-3.5">
            <SelectMenu
              label="Source Outlet"
              defaultValue={sourceId}
              onChange={setSourceId}
              options={outlets.map((o) => ({ value: o.id, label: o.name }))}
            />
            <label className="grid gap-1">
              <span className="text-[12px] font-medium text-ink">Snapshot Name *</span>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Pure Veg Cafe Starter"
                className="dg-input"
              />
            </label>
            <SelectMenu
              label="Category"
              defaultValue={category}
              onChange={setCategory}
              options={[
                { value: 'Cafe', label: 'Cafe' },
                { value: 'North Indian', label: 'North Indian' },
                { value: 'South Indian', label: 'South Indian' },
                { value: 'Bakery', label: 'Bakery' },
                { value: 'Fine Dining', label: 'Fine Dining' },
                { value: 'General', label: 'General' },
              ]}
            />
            <label className="grid gap-1">
              <span className="text-[12px] font-medium text-ink">Description (optional)</span>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Includes 6 categories, starters & theme"
                className="dg-input"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="dg-btn dg-btn-outline dg-btn-sm">
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-[12.5px] font-medium text-white disabled:opacity-50"
                style={{ backgroundColor: primaryColor }}
              >
                {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
                Save
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {applyTarget ? (
        <Modal
          title={`Clone "${applyTarget.name}"`}
          subtitle="Adds this snapshot's menu categories, dishes, modifiers & branding to the selected outlet."
          onClose={() => setApplyTarget(null)}
          widthClass="max-w-md"
        >
          <div className="grid gap-4">
            <SelectMenu
              label="Target Outlet"
              defaultValue={targetOutletId}
              onChange={setTargetOutletId}
              options={outlets.map((o) => ({ value: o.id, label: o.name }))}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setApplyTarget(null)} className="dg-btn dg-btn-outline dg-btn-sm">
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || !targetOutletId}
                onClick={applySnapshot}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-[12.5px] font-medium text-white disabled:opacity-50"
                style={{ backgroundColor: primaryColor }}
              >
                {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
                Apply Snapshot
              </button>
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
