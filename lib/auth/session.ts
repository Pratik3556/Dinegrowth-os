import { cookies, headers } from 'next/headers'
import { and, eq, gt } from 'drizzle-orm'
import { db } from '@/lib/db'
import { sessions, users, type User } from '@/lib/db/schema'
import { randomToken, sha256 } from '@/lib/security'

const SESSION_COOKIE = 'dg_session'
const OUTLET_COOKIE = 'dg_outlet'
const SESSION_DAYS = 30

function isHttpsRequest(headerList: Headers): boolean {
  const proto = headerList.get('x-forwarded-proto')
  if (proto) return proto.split(',')[0]!.trim() === 'https'
  const cfVisitor = headerList.get('cf-visitor')
  if (cfVisitor) return cfVisitor.includes('"https"')
  const host = headerList.get('host') ?? ''
  if (host.startsWith('localhost') || host.startsWith('127.0.0.1')) return false
  if (process.env.NEXT_PUBLIC_APP_URL?.startsWith('https://')) return true
  return process.env.NODE_ENV === 'production'
}

function sessionCookieOptions(headerList: Headers) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: isHttpsRequest(headerList),
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  }
}

export async function createSession(userId: string): Promise<void> {
  const token = randomToken(32)
  const headerList = await headers()
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000)

  await db.insert(sessions).values({
    userId,
    tokenHash: sha256(token),
    expiresAt,
    userAgent: headerList.get('user-agent')?.slice(0, 250) ?? null,
  })

  const jar = await cookies()
  jar.set(SESSION_COOKIE, token, sessionCookieOptions(headerList))
}

export async function getSessionUser(): Promise<User | null> {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  if (!token) return null

  try {
    const [row] = await db
      .select({ user: users, sessionId: sessions.id })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, new Date())))
      .limit(1)
    return row?.user ?? null
  } catch (error) {
    console.log('[v0] session lookup failed:', (error as Error).message)
    return null
  }
}

export async function destroySession(): Promise<void> {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  if (token) {
    await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)))
  }
  jar.delete(SESSION_COOKIE)
  jar.delete(OUTLET_COOKIE)
}

export async function setActiveOutlet(restaurantId: string): Promise<void> {
  const headerList = await headers()
  const jar = await cookies()
  jar.set(OUTLET_COOKIE, restaurantId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(headerList),
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  })
}

export async function readActiveOutletCookie(): Promise<string | null> {
  const jar = await cookies()
  return jar.get(OUTLET_COOKIE)?.value ?? null
}

export const SESSION_COOKIE_NAME = SESSION_COOKIE
