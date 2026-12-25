'use server'

import { revalidatePath } from 'next/cache'
import { and, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { guests } from '@/lib/db/schema'
import { authorize } from '@/lib/auth/context'
import { guestSchema } from '@/lib/validation'
import { normalizeIndianPhone } from '@/lib/phone'
import { parseCsv } from '@/lib/csv'

export type GuestResult = { ok: true } | { ok: false; error: string }

function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string })?.code === '23505'
}

export async function saveGuest(input: unknown): Promise<GuestResult> {
  let context
  try {
    context = await authorize('guests:write')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  const restaurantId = context.restaurant.id
  const id = typeof (input as { id?: unknown })?.id === 'string' ? (input as { id: string }).id : undefined

  const parsed = guestSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the guest details.' }
  }
  const data = parsed.data

  try {
    if (id) {
      const updated = await db
        .update(guests)
        .set({
          name: data.name,
          phone: data.phone,
          email: data.email ?? null,
          birthday: data.birthday || null,
          anniversary: data.anniversary || null,
          tags: data.tags,
          marketingOptIn: data.marketingOptIn,
          notes: data.notes || null,
          updatedAt: new Date(),
        })
        .where(and(eq(guests.id, id), eq(guests.restaurantId, restaurantId)))
        .returning({ id: guests.id })
      if (updated.length === 0) return { ok: false, error: 'That guest no longer exists.' }
    } else {
      await db.insert(guests).values({
        restaurantId,
        name: data.name,
        phone: data.phone,
        email: data.email ?? null,
        birthday: data.birthday || null,
        anniversary: data.anniversary || null,
        tags: data.tags,
        marketingOptIn: data.marketingOptIn,
        notes: data.notes || null,
        source: 'manual',
      })
    }
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        ok: false,
        error: 'A guest with this +91 number already exists in your guest book. Edit that profile instead.',
      }
    }
    console.log('[v0] saveGuest failed:', (error as Error).message)
    return { ok: false, error: 'Could not save that guest. Please try again.' }
  }

  revalidatePath('/dashboard/guests')
  revalidatePath('/dashboard')
  return { ok: true }
}

export async function deleteGuest(id: string): Promise<GuestResult> {
  let context
  try {
    context = await authorize('guests:write')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  await db.delete(guests).where(and(eq(guests.id, id), eq(guests.restaurantId, context.restaurant.id)))
  revalidatePath('/dashboard/guests')
  revalidatePath('/dashboard')
  return { ok: true }
}

export type ImportResult =
  | { ok: true; imported: number; skipped: number; sampleErrors: string[] }
  | { ok: false; error: string }

const HEADER_ALIASES: Record<string, string[]> = {
  name: ['name', 'guest name', 'full name', 'customer', 'customer name'],
  phone: ['phone', 'mobile', 'phone number', 'mobile number', 'whatsapp', 'whatsapp number', 'contact'],
  email: ['email', 'email address', 'e-mail'],
  birthday: ['birthday', 'dob', 'date of birth', 'birth date'],
  anniversary: ['anniversary', 'wedding anniversary'],
  tags: ['tags', 'segments', 'labels'],
  optIn: ['optin', 'opt in', 'marketing opt in', 'marketingoptin', 'consent', 'marketing consent'],
  notes: ['notes', 'note', 'preferences'],
}

function normaliseHeader(value: string): string {
  return value.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ')
}

function parseBool(value: string | undefined): boolean {
  if (!value) return false
  return ['1', 'true', 'yes', 'y', 'opted in', 'opt-in', 'consented'].includes(value.trim().toLowerCase())
}

function normaliseDate(value: string | undefined): string | null {
  if (!value) return null
  const raw = value.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw
  const match = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(raw)
  if (!match) return null
  const [, d, m, y] = match
  const day = d!.padStart(2, '0')
  const month = m!.padStart(2, '0')
  const iso = `${y}-${month}-${day}`
  return Number.isNaN(Date.parse(`${iso}T00:00:00Z`)) ? null : iso
}

/** Imports up to 1,000 guests from CSV, upserting on normalised +91 phone within this outlet only. */
export async function importGuestsCsv(csvText: string): Promise<ImportResult> {
  let context
  try {
    context = await authorize('guests:write')
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
  if (typeof csvText !== 'string' || csvText.trim().length === 0) {
    return { ok: false, error: 'Paste CSV rows or choose a CSV file first.' }
  }
  if (csvText.length > 600_000) {
    return { ok: false, error: 'That file is too large. Split it into files under 1,000 rows.' }
  }

  const rows = parseCsv(csvText)
  if (rows.length < 2) {
    return { ok: false, error: 'The CSV needs a header row and at least one guest row.' }
  }

  const headers = rows[0]!.map(normaliseHeader)
  const columnIndex = (field: keyof typeof HEADER_ALIASES): number => {
    const aliases = HEADER_ALIASES[field]!
    return headers.findIndex((header) => aliases.includes(header))
  }
  const idx = {
    name: columnIndex('name'),
    phone: columnIndex('phone'),
    email: columnIndex('email'),
    birthday: columnIndex('birthday'),
    anniversary: columnIndex('anniversary'),
    tags: columnIndex('tags'),
    optIn: columnIndex('optIn'),
    notes: columnIndex('notes'),
  }
  if (idx.phone < 0) {
    return {
      ok: false,
      error: 'No phone column found. Add a header like Phone, Mobile or WhatsApp number.',
    }
  }

  const dataRows = rows.slice(1, 1001)
  const sampleErrors: string[] = []
  let skipped = rows.length - 1 - dataRows.length
  const records: Array<typeof guests.$inferInsert> = []

  dataRows.forEach((row, index) => {
    const phone = normalizeIndianPhone(row[idx.phone])
    if (!phone) {
      skipped++
      if (sampleErrors.length < 5) {
        sampleErrors.push(`Row ${index + 2}: “${row[idx.phone] ?? ''}” is not a valid Indian mobile number`)
      }
      return
    }
    const name = idx.name >= 0 ? (row[idx.name] ?? '').trim().slice(0, 80) : ''
    const tags =
      idx.tags >= 0
        ? (row[idx.tags] ?? '')
            .split(/[|;]/)
            .map((tag) => tag.trim().slice(0, 24))
            .filter(Boolean)
            .slice(0, 8)
        : []
    records.push({
      restaurantId: context.restaurant.id,
      phone,
      name: name || null,
      email: idx.email >= 0 ? (row[idx.email] ?? '').trim().toLowerCase().slice(0, 200) || null : null,
      birthday: idx.birthday >= 0 ? normaliseDate(row[idx.birthday]) : null,
      anniversary: idx.anniversary >= 0 ? normaliseDate(row[idx.anniversary]) : null,
      tags,
      marketingOptIn: idx.optIn >= 0 ? parseBool(row[idx.optIn]) : false,
      notes: idx.notes >= 0 ? (row[idx.notes] ?? '').trim().slice(0, 500) || null : null,
      source: 'csv_import',
    })
  })

  if (records.length === 0) {
    return {
      ok: false,
      error: 'No valid rows found. Check that the Phone column holds 10-digit Indian mobile numbers.',
    }
  }

  try {
    const chunkSize = 100
    for (let start = 0; start < records.length; start += chunkSize) {
      const chunk = records.slice(start, start + chunkSize)
      await db
        .insert(guests)
        .values(chunk)
        .onConflictDoUpdate({
          target: [guests.restaurantId, guests.phone],
          set: {
            name: sql`coalesce(excluded.name, ${guests.name})`,
            email: sql`coalesce(excluded.email, ${guests.email})`,
            birthday: sql`coalesce(excluded.birthday, ${guests.birthday})`,
            anniversary: sql`coalesce(excluded.anniversary, ${guests.anniversary})`,
            tags: sql`case when jsonb_array_length(excluded.tags) > 0 then excluded.tags else ${guests.tags} end`,
            marketingOptIn: sql`${guests.marketingOptIn} or excluded.marketing_opt_in`,
            notes: sql`coalesce(excluded.notes, ${guests.notes})`,
            updatedAt: new Date(),
          },
        })
    }
  } catch (error) {
    console.log('[v0] importGuestsCsv failed:', (error as Error).message)
    return { ok: false, error: 'The import failed part-way. No changes were saved — please try again.' }
  }

  revalidatePath('/dashboard/guests')
  revalidatePath('/dashboard')
  return { ok: true, imported: records.length, skipped, sampleErrors }
}
