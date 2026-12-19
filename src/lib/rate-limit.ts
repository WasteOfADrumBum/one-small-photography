import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { eq, lt, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { rateLimits } from '@/db/schema';

/**
 * Per-visitor and per-account counters in Postgres (ROADMAP R-7), beside the
 * sitewide limits, so one stranger can't lock the admin out or use up the
 * contact form for everyone. Fixed windows: a count starts again once its
 * window has passed.
 */

/** Rows this old are deleted whenever something is counted; every window here is shorter. */
const PRUNE_AFTER_MS = 24 * 60 * 60 * 1000;

/**
 * IPv6 visitors usually control a whole /64, so they're counted by that prefix.
 * IPv4-mapped IPv6 addresses count as the IPv4 address.
 */
export function networkOf(address: string | undefined): string {
  const ip = (address ?? '').trim();
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1]!;
  if (isIP(ip) === 4) return ip;
  if (isIP(ip) !== 6) return 'unknown';
  const [head = '', tail = ''] = ip.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = ip.includes('::')
    ? [...left, ...Array<string>(8 - left.length - right.length).fill('0'), ...right]
    : left;
  const prefix = groups.slice(0, 4).map((g) => g.padStart(4, '0'));
  return `${prefix.join(':')}::/64`;
}

/**
 * A short keyed hash of the visitor's network, so the table never holds an address.
 * The key comes from DATABASE_URL: whoever can read the table can already reach the
 * database, but a copy of the rows alone can't be matched to addresses.
 */
export function visitorKey(address: string | undefined): string {
  // Counting needs the database anyway, so DATABASE_URL is always set when this matters.
  const secret = `osp-rate-limit:${process.env.DATABASE_URL ?? 'no-database'}`;
  return createHmac('sha256', secret).update(networkOf(address)).digest('hex').slice(0, 32);
}

const rowKey = (bucket: string, who: string) => `${bucket}:${who}`;

/** Adds one to a counter and returns its value in the current window. */
export async function countHit(bucket: string, who: string, windowMs: number): Promise<number> {
  const now = new Date();
  const cutoff = new Date(now.getTime() - windowMs).toISOString();
  const now$ = sql`${now.toISOString()}::timestamptz`;
  const expired = sql`${rateLimits.windowStart} <= ${cutoff}::timestamptz`;
  const [row] = await db()
    .insert(rateLimits)
    .values({ key: rowKey(bucket, who), count: 1, windowStart: now })
    .onConflictDoUpdate({
      target: rateLimits.key,
      // Both use the row as it was before this update.
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
        windowStart: sql`case when ${expired} then ${now$} else ${rateLimits.windowStart} end`,
      },
    })
    .returning({ count: rateLimits.count });
  await db()
    .delete(rateLimits)
    .where(lt(rateLimits.windowStart, new Date(now.getTime() - PRUNE_AFTER_MS)));
  return row?.count ?? 1;
}

/** A counter's value in the current window, without adding to it. */
export async function peekHits(bucket: string, who: string, windowMs: number): Promise<number> {
  const [row] = await db()
    .select({ count: rateLimits.count, windowStart: rateLimits.windowStart })
    .from(rateLimits)
    .where(eq(rateLimits.key, rowKey(bucket, who)))
    .limit(1);
  if (!row || row.windowStart.getTime() <= Date.now() - windowMs) return 0;
  return row.count;
}

export async function clearHits(bucket: string, who: string): Promise<void> {
  await db()
    .delete(rateLimits)
    .where(eq(rateLimits.key, rowKey(bucket, who)));
}
