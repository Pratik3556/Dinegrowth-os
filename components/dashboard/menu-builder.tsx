'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, Search, Trash2 } from 'lucide-react'
import { Modal } from '@/components/ui/modal'
import { DietBadge, type DietValue } from '@/components/ui/diet-badge'
import { SelectMenu } from '@/components/ui/select-menu'
import { TimePicker } from '@/components/ui/time-picker'
import { ActionButton } from '@/components/dashboard/action-button'
import type { ModifierGroup } from '@/lib/db/schema'
import {
  createCategory,
  deleteCategory,
  deleteMenuItem,
  moveCategory,
  moveMenuItem,
  saveMenuItem,
  toggleMenuItem,
  updateCategory,
} from '@/lib/actions/menu'
import { formatInr } from '@/lib/format'

export type BuilderItem = {
  id: string
  categoryId: string
  name: string
  description: string | null
  priceInr: number
  diet: DietValue
  isJain: boolean
  spiceLevel: number
  allergens: string[]
  isAvailable: boolean
  isSignature: boolean
  modifierGroups?: ModifierGroup[]
  dailyStock?: number | null
  stockRemaining?: number | null
}

export type BuilderCategory = {
  id: string
  name: string
  description: string | null
  availableDays?: number[]
  availableStart?: string | null
  availableEnd?: string | null
  items: BuilderItem[]
}

const WEEKDAY_PILLS = [
  { d: 1, label: 'Mon' },
  { d: 2, label: 'Tue' },
  { d: 3, label: 'Wed' },
  { d: 4, label: 'Thu' },
  { d: 5, label: 'Fri' },
  { d: 6, label: 'Sat' },
  { d: 0, label: 'Sun' },
]

const DIET_OPTIONS = [
  { value: 'veg', label: 'Veg' },
  { value: 'non_veg', label: 'Non-veg' },
  { value: 'egg', label: 'Egg' },
  { value: 'jain', label: 'Jain' },
]

const SPICE_OPTIONS = [
  { value: '0', label: 'Not spicy' },
  { value: '1', label: 'Mild' },
  { value: '2', label: 'Medium' },
  { value: '3', label: 'Fiery' },
]

const compactButton =
  'flex h-8 min-w-8 items-center justify-center rounded-full border border-line bg-white px-2 text-[12px] font-semibold text-ink hover:border-rose disabled:opacity-50'

function DialogShell({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  children: React.ReactNode
}) {
  return (
    <Modal title={title} subtitle={subtitle} onClose={onClose} widthClass="max-w-lg">
      {children}
    </Modal>
  )
}

function CategoryDialog({
  category,
  onClose,
}: {
  category?: BuilderCategory
  onClose: () => void
}) {
  const router = useRouter()
  const [name, setName] = useState(category?.name ?? '')
  const [description, setDescription] = useState(category?.description ?? '')
  const [availableDays, setAvailableDays] = useState<number[]>(category?.availableDays ?? [])
  const [availableStart, setAvailableStart] = useState(category?.availableStart ?? '')
  const [availableEnd, setAvailableEnd] = useState(category?.availableEnd ?? '')
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  function toggleDay(day: number) {
    setAvailableDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]))
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    if (name.trim().length < 2) {
      setError('Enter a category name, e.g. Starters.')
      return
    }
    startTransition(async () => {
      const payload = {
        name,
        description,
        availableDays,
        availableStart: availableStart || null,
        availableEnd: availableEnd || null,
      }
      const result = category
        ? await updateCategory({ id: category.id, ...payload })
        : await createCategory(payload)
      if (!result.ok) {
        setError(result.error)
        return
      }
      router.refresh()
      onClose()
    })
  }

  return (
    <DialogShell
      title={category ? 'Edit category' : 'New menu category'}
      subtitle="Categories group dishes on your public menu and in the print-ready cards."
      onClose={onClose}
    >
      <form onSubmit={submit} noValidate className="grid gap-4">
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Category name</span>
          <input
            className="dg-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Starters"
            maxLength={60}
            autoFocus
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">
            Description <span className="font-normal text-muted">(optional)</span>
          </span>
          <input
            className="dg-input"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Small plates to open the table"
            maxLength={160}
          />
        </label>

        {/* Timed / Happy Hour Schedule */}
        <div className="grid gap-2.5 rounded-xl border border-line bg-paper/45 p-3.5">
          <div>
            <p className="text-[12.5px] font-semibold text-ink">
              Schedule / Happy Hour <span className="font-normal text-muted">(optional)</span>
            </p>
            <p className="text-[11px] text-muted">
              Leave empty to show all day. Restrict days or hours for breakfast, lunch thali, or happy hour.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAY_PILLS.map((w) => {
              const active = availableDays.includes(w.d)
              return (
                <button
                  key={w.d}
                  type="button"
                  onClick={() => toggleDay(w.d)}
                  className={
                    active
                      ? 'rounded-full bg-red px-2.5 py-1 text-[11px] font-semibold text-white'
                      : 'rounded-full border border-line bg-white px-2.5 py-1 text-[11px] font-medium text-muted hover:text-ink'
                  }
                >
                  {w.label}
                </button>
              )
            })}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <TimePicker
              label="From"
              value={availableStart || '12:00'}
              onChange={setAvailableStart}
            />
            <TimePicker
              label="Until"
              value={availableEnd || '15:00'}
              onChange={setAvailableEnd}
            />
          </div>
          {availableStart || availableEnd ? (
            <button
              type="button"
              onClick={() => {
                setAvailableStart('')
                setAvailableEnd('')
              }}
              className="self-start text-[11px] font-medium text-muted hover:text-ink hover:underline"
            >
              Clear time window (show all day)
            </button>
          ) : null}
        </div>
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
            {pending ? 'Saving…' : category ? 'Save category' : 'Create category'}
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

function ItemDialog({
  categories,
  categoryId,
  item,
  onClose,
}: {
  categories: BuilderCategory[]
  categoryId: string
  item?: BuilderItem
  onClose: () => void
}) {
  const router = useRouter()
  const [name, setName] = useState(item?.name ?? '')
  const [price, setPrice] = useState(item ? String(item.priceInr) : '')
  const [category, setCategory] = useState(item?.categoryId ?? categoryId)
  const [diet, setDiet] = useState<DietValue>(item?.diet ?? 'veg')
  const [spice, setSpice] = useState(String(item?.spiceLevel ?? 0))
  const [description, setDescription] = useState(item?.description ?? '')
  const [allergens, setAllergens] = useState((item?.allergens ?? []).join(', '))
  const [isJain, setIsJain] = useState(item?.isJain ?? false)
  const [isSignature, setIsSignature] = useState(item?.isSignature ?? false)
  const [dailyStock, setDailyStock] = useState(item?.dailyStock ? String(item.dailyStock) : '')
  const [modifierGroups, setModifierGroups] = useState<ModifierGroup[]>(item?.modifierGroups ?? [])
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    const priceNumber = Number(price)
    if (name.trim().length < 2) {
      setError('Enter the dish name.')
      return
    }
    if (!Number.isFinite(priceNumber) || priceNumber < 0 || !Number.isInteger(priceNumber)) {
      setError('Price should be a whole number in rupees, e.g. 340.')
      return
    }
    const allergenList = allergens
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean)
      .slice(0, 8)

    startTransition(async () => {
      const result = await saveMenuItem({
        id: item?.id,
        categoryId: category,
        name,
        description,
        priceInr: priceNumber,
        diet,
        isJain,
        spiceLevel: Number(spice),
        isSignature,
        allergens: allergenList,
        dailyStock: dailyStock.trim() ? Number(dailyStock) : null,
        modifierGroups,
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
    <DialogShell
      title={item ? 'Edit dish' : 'Add a dish'}
      subtitle="Prices show in ₹ on your menu page. Dietary marks help guests order with confidence."
      onClose={onClose}
    >
      <form onSubmit={submit} noValidate className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-[1.4fr_1fr]">
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-semibold">Dish name</span>
            <input
              className="dg-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Dahi Ke Kebab"
              maxLength={80}
              autoFocus
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-semibold">Price in ₹</span>
            <input
              className="dg-input"
              inputMode="numeric"
              value={price}
              onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
              placeholder="340"
            />
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <SelectMenu
            label="Category"
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
            defaultValue={category}
            onChange={setCategory}
          />
          <SelectMenu label="Dietary type" options={DIET_OPTIONS} defaultValue={diet} onChange={(v) => setDiet(v as DietValue)} />
        </div>

        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">
            Description <span className="font-normal text-muted">(optional)</span>
          </span>
          <textarea
            className="dg-input min-h-20 resize-y"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={300}
            placeholder="Hung curd, green chilli and mint, pan-seared till golden."
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <SelectMenu label="Spice level" options={SPICE_OPTIONS} defaultValue={spice} onChange={setSpice} />
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-semibold">
              Allergens <span className="font-normal text-muted">(comma separated)</span>
            </span>
            <input
              className="dg-input"
              value={allergens}
              onChange={(e) => setAllergens(e.target.value)}
              placeholder="Dairy, Nuts, Gluten"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-4">
          <label className="flex cursor-pointer items-center gap-2 text-[13px] font-semibold">
            <input type="checkbox" checked={isJain} onChange={(e) => setIsJain(e.target.checked)} className="size-4 accent-[#880e16]" />
            Available as Jain (no onion / garlic)
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-[13px] font-semibold">
            <input type="checkbox" checked={isSignature} onChange={(e) => setIsSignature(e.target.checked)} className="size-4 accent-[#880e16]" />
            Chef&apos;s signature
          </label>
        </div>

        {/* Auto-86 Daily Limit */}
        <div className="rounded-xl border border-line bg-paper/45 p-3">
          <label className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="block text-[12.5px] font-semibold text-ink">
                Daily stock limit / Auto-86 <span className="font-normal text-muted">(optional)</span>
              </span>
              <span className="block text-[11px] text-muted">
                Auto-marks Sold Out once ordered down to 0. Resets every day.
              </span>
            </div>
            <input
              type="number"
              min={1}
              max={999}
              value={dailyStock}
              onChange={(e) => setDailyStock(e.target.value)}
              placeholder="Unlimited"
              className="dg-input w-28 font-mono text-[13px]"
            />
          </label>
        </div>

        {/* Modifiers & Add-ons */}
        <div className="grid gap-2.5 rounded-xl border border-line bg-paper/45 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[12.5px] font-semibold text-ink">Modifiers &amp; Add-ons</p>
              <p className="text-[11px] text-muted">e.g. Portion (Half / Full), Extra Cheese (+₹40)</p>
            </div>
            <button
              type="button"
              onClick={() =>
                setModifierGroups((prev) => [
                  ...prev,
                  { name: '', multi: false, required: false, options: [{ name: '', priceInr: 0 }] },
                ])
              }
              className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-white px-2 text-[11px] font-semibold text-ink hover:border-ink/30"
            >
              <Plus className="size-3" /> Add group
            </button>
          </div>
          {modifierGroups.map((grp, gIdx) => (
            <div key={gIdx} className="grid gap-2 rounded-lg border border-line bg-white p-2.5">
              <div className="flex items-center gap-2">
                <input
                  value={grp.name}
                  onChange={(e) =>
                    setModifierGroups((prev) =>
                      prev.map((g, i) => (i === gIdx ? { ...g, name: e.target.value } : g)),
                    )
                  }
                  placeholder="Group name (e.g. Size / Extras)"
                  className="h-8 flex-1 rounded-md border border-line px-2 text-[12px] outline-none"
                />
                <label className="flex items-center gap-1 text-[11px] text-muted">
                  <input
                    type="checkbox"
                    checked={Boolean(grp.multi)}
                    onChange={(e) =>
                      setModifierGroups((prev) =>
                        prev.map((g, i) => (i === gIdx ? { ...g, multi: e.target.checked } : g)),
                      )
                    }
                  />
                  Multi
                </label>
                <button
                  type="button"
                  onClick={() => setModifierGroups((prev) => prev.filter((_, i) => i !== gIdx))}
                  className="text-muted hover:text-red"
                  aria-label="Remove group"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
              {grp.options.map((opt, oIdx) => (
                <div key={oIdx} className="flex items-center gap-2">
                  <input
                    value={opt.name}
                    onChange={(e) =>
                      setModifierGroups((prev) =>
                        prev.map((g, i) =>
                          i === gIdx
                            ? {
                                ...g,
                                options: g.options.map((o, j) =>
                                  j === oIdx ? { ...o, name: e.target.value } : o,
                                ),
                              }
                            : g,
                        ),
                      )
                    }
                    placeholder="Option (e.g. Full / Extra Cheese)"
                    className="h-7.5 flex-1 rounded-md border border-line px-2 text-[12px] outline-none"
                  />
                  <input
                    type="number"
                    min={0}
                    value={opt.priceInr}
                    onChange={(e) =>
                      setModifierGroups((prev) =>
                        prev.map((g, i) =>
                          i === gIdx
                            ? {
                                ...g,
                                options: g.options.map((o, j) =>
                                  j === oIdx
                                    ? { ...o, priceInr: Math.max(0, Number(e.target.value) || 0) }
                                    : o,
                                ),
                              }
                            : g,
                        ),
                      )
                    }
                    placeholder="+₹"
                    className="h-7.5 w-20 rounded-md border border-line px-2 font-mono text-[12px] outline-none"
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setModifierGroups((prev) =>
                    prev.map((g, i) =>
                      i === gIdx ? { ...g, options: [...g.options, { name: '', priceInr: 0 }] } : g,
                    ),
                  )
                }
                className="self-start text-[11px] font-semibold text-red hover:underline"
              >
                + Add option
              </button>
            </div>
          ))}
        </div>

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
            {pending ? 'Saving…' : item ? 'Save dish' : 'Add dish'}
          </button>
        </div>
      </form>
    </DialogShell>
  )
}

export function MenuBuilder({
  categories,
  canWrite,
}: {
  categories: BuilderCategory[]
  canWrite: boolean
}) {
  const [categoryDialog, setCategoryDialog] = useState<{ category?: BuilderCategory } | null>(null)
  const [itemDialog, setItemDialog] = useState<{ categoryId: string; item?: BuilderItem } | null>(null)
  const [menuSearch, setMenuSearch] = useState('')

  const totalItems = categories.reduce((sum, category) => sum + category.items.length, 0)
  const q = menuSearch.trim().toLowerCase()
  const visibleCategories = q
    ? categories
        .map((cat) => ({
          ...cat,
          items: cat.items.filter(
            (i) =>
              i.name.toLowerCase().includes(q) ||
              (i.description ?? '').toLowerCase().includes(q) ||
              cat.name.toLowerCase().includes(q) ||
              i.diet.toLowerCase().includes(q),
          ),
        }))
        .filter((cat) => cat.items.length > 0 || cat.name.toLowerCase().includes(q))
    : categories

  return (
    <div className="grid gap-5">
      {canWrite ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-muted">
            {categories.length} {categories.length === 1 ? 'category' : 'categories'} · {totalItems}{' '}
            {totalItems === 1 ? 'dish' : 'dishes'}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setCategoryDialog({})} className="dg-btn dg-btn-outline dg-btn-sm">
              <Plus className="size-4" aria-hidden="true" /> New category
            </button>
            <button
              type="button"
              onClick={() => setItemDialog({ categoryId: categories[0]?.id ?? '' })}
              disabled={categories.length === 0}
              className="dg-btn dg-btn-primary dg-btn-sm"
            >
              <Plus className="size-4" aria-hidden="true" /> Add dish
            </button>
          </div>
        </div>
      ) : (
        <p className="rounded-2xl border border-peach-line bg-peach px-4 py-3 text-[13px] font-medium">
          Your role can view the menu but not edit it. Ask an owner or manager to make changes.
        </p>
      )}

      {categories.length === 0 ? (
        <div className="dg-card p-8 text-center">
          <h2 className="text-[24px]">Your menu is empty</h2>
          <p className="mx-auto mt-2 max-w-md text-[14px] text-muted">
            Start with a category like Starters or Mains, then add your first dish with its price in ₹.
          </p>
          {canWrite ? (
            <button type="button" onClick={() => setCategoryDialog({})} className="dg-btn dg-btn-primary mt-5">
              Create first category
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={menuSearch}
            onChange={(e) => setMenuSearch(e.target.value)}
            placeholder="Search dishes, categories or diet…"
            className="dg-input py-2 pl-9 text-[13.5px]"
            aria-label="Search menu"
          />
        </div>
        <p className="text-[12.5px] text-muted">
          {visibleCategories.reduce((s, c) => s + c.items.length, 0)} of {totalItems} dishes
        </p>
      </div>

      <div className="grid gap-4">
        {visibleCategories.map((category, categoryIndex) => (
          <section key={category.id} className="dg-card overflow-hidden">
            <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line bg-paper px-5 py-4">
              <div className="min-w-0">
                <h2 className="text-[21px] leading-tight">{category.name}</h2>
                {category.description ? (
                  <p className="mt-0.5 text-[13px] text-muted">{category.description}</p>
                ) : null}
                <p className="mt-1 text-[12px] font-semibold text-muted">
                  {category.items.length} {category.items.length === 1 ? 'dish' : 'dishes'}
                </p>
              </div>
              {canWrite ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <ActionButton
                    action={moveCategory.bind(null, category.id, 'up')}
                    label="↑"
                    ariaLabel={`Move ${category.name} up`}
                    className={compactButton}
                  />
                  <ActionButton
                    action={moveCategory.bind(null, category.id, 'down')}
                    label="↓"
                    ariaLabel={`Move ${category.name} down`}
                    className={compactButton}
                  />
                  <button
                    type="button"
                    onClick={() => setItemDialog({ categoryId: category.id })}
                    className="dg-btn dg-btn-primary dg-btn-sm"
                  >
                    <Plus className="size-3.5" aria-hidden="true" /> Add dish
                  </button>
                  <button
                    type="button"
                    onClick={() => setCategoryDialog({ category })}
                    className="dg-btn dg-btn-outline dg-btn-sm"
                  >
                    Edit
                  </button>
                  <ActionButton
                    action={deleteCategory.bind(null, category.id)}
                    label="Delete"
                    pendingLabel="Deleting…"
                    confirmText={`Delete “${category.name}” and its ${category.items.length} dishes? This cannot be undone.`}
                    className="rounded-full border border-line px-3 py-1.5 text-[12px] font-semibold text-muted hover:border-red hover:text-red"
                  />
                </div>
              ) : null}
            </header>

            {category.items.length === 0 ? (
              <p className="px-5 py-6 text-[13px] text-muted">
                No dishes in this category yet.{canWrite ? ' Use “Add dish” to create the first one.' : ''}
              </p>
            ) : (
              <ul className="divide-y divide-line px-5">
                {category.items.map((item) => (
                  <li key={item.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <h3 className="text-[15px] font-bold leading-snug">{item.name}</h3>
                        {item.isSignature ? (
                          <span className="rounded-full border border-pink-line bg-pink px-2 py-0.5 text-[11px] font-bold">
                            Signature
                          </span>
                        ) : null}
                        {!item.isAvailable ? (
                          <span className="rounded-full border border-peach-line bg-peach px-2 py-0.5 text-[11px] font-bold">
                            86 · out of stock
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        <DietBadge diet={item.diet} isJain={item.isJain && item.diet !== 'jain'} size="sm" />
                        {item.spiceLevel > 0 ? (
                          <span className="text-[12px] font-semibold text-muted">
                            Spice: {SPICE_OPTIONS[item.spiceLevel]?.label ?? item.spiceLevel}
                          </span>
                        ) : null}
                        {item.allergens.length > 0 ? (
                          <span className="text-[12px] text-muted">Contains: {item.allergens.join(', ')}</span>
                        ) : null}
                      </div>
                      {item.description ? (
                        <p className="mt-1.5 max-w-xl text-[13px] leading-relaxed text-muted">{item.description}</p>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                      <span className="text-[16px] font-bold tabular-nums">{formatInr(item.priceInr)}</span>
                      {canWrite ? (
                        <ActionButton
                          action={toggleMenuItem.bind(null, item.id)}
                          label={item.isAvailable ? 'Available' : 'Out of stock'}
                          pendingLabel="…"
                          ariaLabel={
                            item.isAvailable
                              ? `Mark ${item.name} as out of stock`
                              : `Mark ${item.name} as available`
                          }
                          className={
                            item.isAvailable
                              ? 'rounded-full border border-green-line bg-green px-3 py-1 text-[12px] font-bold text-ink'
                              : 'rounded-full border border-line bg-paper px-3 py-1 text-[12px] font-bold text-muted'
                          }
                        />
                      ) : null}
                    </div>

                    {canWrite ? (
                      <div className="flex items-center gap-1.5">
                        <ActionButton
                          action={moveMenuItem.bind(null, item.id, 'up')}
                          label="↑"
                          ariaLabel={`Move ${item.name} up`}
                          className={compactButton}
                        />
                        <ActionButton
                          action={moveMenuItem.bind(null, item.id, 'down')}
                          label="↓"
                          ariaLabel={`Move ${item.name} down`}
                          className={compactButton}
                        />
                        <button
                          type="button"
                          onClick={() => setItemDialog({ categoryId: category.id, item })}
                          className="flex h-8 items-center rounded-full border border-line bg-white px-2.5 text-[12px] font-semibold hover:border-rose"
                        >
                          Edit
                        </button>
                        <ActionButton
                          action={deleteMenuItem.bind(null, item.id)}
                          label="Delete"
                          pendingLabel="…"
                          confirmText={`Delete “${item.name}” from the menu?`}
                          className="flex h-8 items-center rounded-full border border-line px-2.5 text-[12px] font-semibold text-muted hover:border-red hover:text-red"
                        />
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            <span className="sr-only">Category {categoryIndex + 1}</span>
          </section>
        ))}
      </div>

      {categoryDialog ? (
        <CategoryDialog category={categoryDialog.category} onClose={() => setCategoryDialog(null)} />
      ) : null}
      {itemDialog ? (
        <ItemDialog
          categories={categories}
          categoryId={itemDialog.categoryId}
          item={itemDialog.item}
          onClose={() => setItemDialog(null)}
        />
      ) : null}
    </div>
  )
}
