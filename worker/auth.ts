import { generateSecureToken, hashPasswordPbkdf2, sha256Hex, verifyPassword } from './crypto'
import type { WorkerEnv } from './types'

export const SESSION_COOKIE_NAME = 'windwings_admin_session'
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7 // 7 days

export function parseCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    const k = part.slice(0, idx).trim()
    if (k === name) return decodeURIComponent(part.slice(idx + 1).trim())
  }
  return null
}

export function buildSessionCookie(token: string, requestUrl: string, maxAge = SESSION_TTL_SECONDS): string {
  const secure = new URL(requestUrl).protocol === 'https:' ? '; Secure' : ''
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`
}

export function clearSessionCookie(requestUrl: string): string {
  return buildSessionCookie('', requestUrl, 0)
}

export async function checkRateLimit(
  db: D1Database,
  bucketKey: string,
  maxRequests: number,
  windowSeconds: number,
): Promise<{ allowed: boolean; remaining: number; resetAt: number }> {
  const now = Math.floor(Date.now() / 1000)
  const existing = await db
    .prepare('SELECT count, reset_at FROM rate_limits WHERE bucket_key = ?')
    .bind(bucketKey)
    .first<{ count: number; reset_at: number }>()

  if (!existing || existing.reset_at <= now) {
    const resetAt = now + windowSeconds
    await db
      .prepare('INSERT INTO rate_limits (bucket_key, count, reset_at) VALUES (?, 1, ?) ON CONFLICT(bucket_key) DO UPDATE SET count = 1, reset_at = excluded.reset_at')
      .bind(bucketKey, resetAt)
      .run()
    return { allowed: true, remaining: Math.max(0, maxRequests - 1), resetAt }
  }

  if (existing.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetAt: existing.reset_at }
  }

  const nextCount = existing.count + 1
  await db
    .prepare('UPDATE rate_limits SET count = ? WHERE bucket_key = ?')
    .bind(nextCount, bucketKey)
    .run()

  return { allowed: true, remaining: Math.max(0, maxRequests - nextCount), resetAt: existing.reset_at }
}

interface StoredAdminAuth {
  username?: string
  passwordHash: string
  updatedAt: string
}

export async function resolveAdminCredentials(env: WorkerEnv): Promise<{ username: string; verifier: string } | null> {
  const defaultUser = env.ADMIN_USERNAME || 'windwings'
  try {
    const row = await env.DB
      .prepare("SELECT value_json FROM site_settings WHERE key = 'admin_auth'")
      .first<{ value_json: string }>()
    if (row?.value_json) {
      const parsed = JSON.parse(row.value_json) as StoredAdminAuth
      if (parsed.passwordHash) {
        return { username: parsed.username || defaultUser, verifier: parsed.passwordHash }
      }
    }
  } catch {
    // Fallback to secret env below
  }

  const secret = env.ADMIN_PASSWORD_HASH || env.ADMIN_PASSWORD
  if (!secret) return null
  return { username: defaultUser, verifier: secret }
}

export async function verifyAdminLogin(env: WorkerEnv, username: string, password: string): Promise<boolean> {
  const creds = await resolveAdminCredentials(env)
  if (!creds) return false
  if (username.trim() !== creds.username) return false
  return verifyPassword(password, creds.verifier)
}

export async function updateAdminPassword(db: D1Database, username: string, newPassword: string): Promise<void> {
  const passwordHash = await hashPasswordPbkdf2(newPassword)
  const payload: StoredAdminAuth = {
    username,
    passwordHash,
    updatedAt: new Date().toISOString(),
  }
  await db
    .prepare(
      "INSERT INTO site_settings (key, value_json, updated_at) VALUES ('admin_auth', ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at",
    )
    .bind(JSON.stringify(payload))
    .run()
}

export async function createAdminSession(db: D1Database, username: string): Promise<string> {
  const token = generateSecureToken(32)
  const tokenHash = await sha256Hex(token)
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString()
  await db
    .prepare('INSERT INTO admin_sessions (token_hash, username, expires_at) VALUES (?, ?, ?)')
    .bind(tokenHash, username, expiresAt)
    .run()
  // Opportunistic cleanup of expired sessions
  await db
    .prepare("DELETE FROM admin_sessions WHERE expires_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now')")
    .run()
  return token
}

export async function deleteAdminSession(db: D1Database, request: Request): Promise<void> {
  const token = parseCookie(request.headers.get('Cookie'), SESSION_COOKIE_NAME)
  if (!token) return
  const tokenHash = await sha256Hex(token)
  await db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').bind(tokenHash).run()
}

export async function requireAdmin(request: Request, env: WorkerEnv): Promise<{ username: string } | null> {
  const token = parseCookie(request.headers.get('Cookie'), SESSION_COOKIE_NAME)
  if (!token) return null
  const tokenHash = await sha256Hex(token)
  const row = await env.DB
    .prepare("SELECT username FROM admin_sessions WHERE token_hash = ? AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')")
    .bind(tokenHash)
    .first<{ username: string }>()
  return row ? { username: row.username } : null
}
