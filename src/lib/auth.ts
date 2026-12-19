import { createHash, randomBytes } from 'node:crypto';
import type { AstroCookies } from 'astro';
import { eq, lt } from 'drizzle-orm';
import { clearHits, countHit, peekHits, visitorKey } from '@/lib/rate-limit';
import { db } from '@/db/client';
import { sessions, users, type User } from '@/db/schema';
import { burnPasswordCheck, hashPassword, needsRehash, verifyPassword } from '@/lib/password';

export { hashPassword };

export const SESSION_COOKIE = 'osp_session';
const SESSION_DAYS = 30;
/** Misses from one visitor (network address) before that visitor waits out the window. */
const MAX_FAILED_LOGINS_PER_VISITOR = 5;
/**
 * Misses from everyone, within the window, before the account itself locks. Well above
 * the per-visitor limit, so it takes several visitors at once to lock the owner out.
 */
const MAX_FAILED_LOGINS_PER_ACCOUNT = 25;
const LOCKOUT_MINUTES = 15;
const LOCKOUT_MS = LOCKOUT_MINUTES * 60_000;
export const MIN_PASSWORD_LENGTH = 12;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export async function hasAnyUser(): Promise<boolean> {
  const rows = await db().select({ id: users.id }).from(users).limit(1);
  return rows.length > 0;
}

export type LoginResult = { ok: true; user: User } | { ok: false; reason: 'invalid' | 'locked' };

/**
 * Checks a sign-in from one visitor (their network address, as Astro reports it).
 * A visitor with five misses in 15 minutes is refused before any password check,
 * whatever account they try; a good sign-in clears their count.
 */
export async function attemptLogin(
  email: string,
  password: string,
  address?: string,
): Promise<LoginResult> {
  const visitor = visitorKey(address);
  if ((await peekHits('login', visitor, LOCKOUT_MS)) >= MAX_FAILED_LOGINS_PER_VISITOR)
    return { ok: false, reason: 'locked' };
  const result = await checkPassword(email, password);
  if (result.ok) {
    await clearHits('login', visitor);
    return result;
  }
  // A sign-in refused because the whole account is locked isn't this visitor's miss.
  if (result.reason === 'locked') return result;
  const misses = await countHit('login', visitor, LOCKOUT_MS);
  return misses >= MAX_FAILED_LOGINS_PER_VISITOR ? { ok: false, reason: 'locked' } : result;
}

/** Checks a password, locking the account for a while after many failures from anyone. */
async function checkPassword(email: string, password: string): Promise<LoginResult> {
  const [user] = await db()
    .select()
    .from(users)
    .where(eq(users.email, email.trim().toLowerCase()))
    .limit(1);

  if (!user) {
    // Spend the same time as a real check so response timing doesn't reveal valid emails.
    await burnPasswordCheck(password);
    return { ok: false, reason: 'invalid' };
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) return { ok: false, reason: 'locked' };

  if (!(await verifyPassword(password, user.passwordHash))) {
    // Counted in the database, in a window, so parallel guesses can't each write back the
    // same stale count and old misses don't add up to a lock days later.
    const misses = await countHit('account', user.id, LOCKOUT_MS);
    const locked = misses >= MAX_FAILED_LOGINS_PER_ACCOUNT;
    if (locked) {
      await db()
        .update(users)
        .set({ failedLogins: 0, lockedUntil: new Date(Date.now() + LOCKOUT_MS) })
        .where(eq(users.id, user.id));
      await clearHits('account', user.id);
    }
    return { ok: false, reason: locked ? 'locked' : 'invalid' };
  }

  if (user.failedLogins > 0 || user.lockedUntil) {
    await db()
      .update(users)
      .set({ failedLogins: 0, lockedUntil: null })
      .where(eq(users.id, user.id));
  }
  if (needsRehash(user.passwordHash)) await upgradeHash(user, password);
  return { ok: true, user };
}

/**
 * Re-hashes a password stored at an older scrypt cost, now that we have it in hand.
 * A failure here is logged and the sign-in still succeeds; the next one tries again.
 */
async function upgradeHash(user: User, password: string): Promise<void> {
  try {
    const passwordHash = await hashPassword(password);
    await db().update(users).set({ passwordHash }).where(eq(users.id, user.id));
  } catch (err) {
    console.error('Could not upgrade the stored password hash:', (err as Error).name);
  }
}

export async function startSession(userId: string, cookies: AstroCookies): Promise<void> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db()
    .insert(sessions)
    .values({ id: hashToken(token), userId, expiresAt });
  // Opportunistically clear out expired sessions.
  await db().delete(sessions).where(lt(sessions.expiresAt, new Date()));
  cookies.set(SESSION_COOKIE, token, {
    path: '/',
    httpOnly: true,
    secure: import.meta.env.PROD,
    sameSite: 'lax',
    expires: expiresAt,
  });
}

export async function getSessionUser(cookies: AstroCookies): Promise<User | null> {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const [row] = await db()
    .select({ user: users, expiresAt: sessions.expiresAt })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.id, hashToken(token)))
    .limit(1);
  if (!row || row.expiresAt < new Date()) return null;
  return row.user;
}

export async function endSession(cookies: AstroCookies): Promise<void> {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (token)
    await db()
      .delete(sessions)
      .where(eq(sessions.id, hashToken(token)));
  cookies.delete(SESSION_COOKIE, { path: '/' });
}
