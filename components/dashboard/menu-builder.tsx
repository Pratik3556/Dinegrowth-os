'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { DietBadge, type DietValue } from '@/components/ui/diet-badge'
import { SelectMenu } from '@/components/ui/select-menu'
import { ActionButton } from '@/components/dashboard/action-button'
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
}

export type BuilderCategory = {
  id: string
  name: string
  description: string | null
  items: BuilderItem[]
}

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
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    headingRef.current?.focus()
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#2a0d0d]/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-5">
      <button type="button" aria-label="Close dialog" tabIndex={-1} className="absolute inset-0 cursor-default" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="menu-dialog-title"
        className="relative z-10 max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[24px] border border-line bg-paper p-5 shadow-[0_30px_80px_rgba(57,19,20,0.3)] sm:rounded-[24px] sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="menu-dialog-title" ref={headingRef} tabIndex={-1} className="text-[24px] outline-none">
              {title}
            </h2>
            {subtitle ? <p className="mt-1 text-[13px] text-muted">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-line bg-white hover:bg-soft"
          >
            <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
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
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()

  function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    if (name.trim().length < 2) {
      setError('Enter a category name, e.g. Starters.')
      return
    }
    startTransition(async () => {
      const result = category
        ? await updateCategory({ id: category.id, name, description })
        : await createCategory({ name, description })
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

  const totalItems = categories.reduce((sum, category) => sum + category.items.length, 0)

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

      <div className="grid gap-4">
        {categories.map((category, categoryIndex) => (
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
