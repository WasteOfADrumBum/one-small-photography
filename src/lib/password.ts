import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

/**
 * Password hashing with scrypt at OWASP's recommended cost (N=2^17, r=8, p=1).
 * The cost is stored with each hash (`scrypt$N=131072,r=8,p=1$<salt>$<key>`), so
 * it can be raised again later; hashes from before that (`scrypt$<salt>$<key>`)
 * used N=2^14 and are upgraded on the next successful sign-in (see needsRehash).
 * scripts/lib/admin-password.mjs makes the same format; a test checks they agree.
 */
export type ScryptParams = { N: number; r: number; p: number };

export const SCRYPT_PARAMS: ScryptParams = { N: 2 ** 17, r: 8, p: 1 };
/** What every hash without stored parameters was made with. */
export const LEGACY_SCRYPT_PARAMS: ScryptParams = { N: 2 ** 14, r: 8, p: 1 };
/**
 * scrypt needs about 128 * N * r bytes (128 MiB at the current cost), more than
 * Node's 32 MiB default allows. Twice that leaves headroom and still fits easily
 * in a 2 GB Vercel function.
 */
export const SCRYPT_MAXMEM = 256 * 1024 * 1024;
const KEY_LENGTH = 64;
const HEX = /^[0-9a-f]+$/;

const sameParams = (a: ScryptParams, b: ScryptParams) => a.N === b.N && a.r === b.r && a.p === b.p;

/** Refuses parameters a tampered or corrupt hash could use to exhaust memory or time. */
function plausible({ N, r, p }: ScryptParams): boolean {
  const powerOfTwo = Number.isInteger(N) && N > 1 && (N & (N - 1)) === 0;
  const smallInt = (n: number, max: number) => Number.isInteger(n) && n >= 1 && n <= max;
  return (
    powerOfTwo &&
    N <= 2 ** 20 &&
    smallInt(r, 32) &&
    smallInt(p, 16) &&
    128 * N * r * 2 <= SCRYPT_MAXMEM
  );
}

function scryptAsync(password: string, salt: Buffer, params: ScryptParams): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, { ...params, maxmem: SCRYPT_MAXMEM }, (err, key) =>
      err ? reject(err) : resolve(key),
    );
  });
}

type ParsedHash = { params: ScryptParams; salt: Buffer; key: Buffer };

/** Reads either hash format; undefined for anything else. */
export function parseHash(stored: string): ParsedHash | undefined {
  const parts = stored.split('$');
  if (parts[0] !== 'scrypt') return undefined;
  let params: ScryptParams;
  let saltHex: string | undefined;
  let keyHex: string | undefined;
  if (parts.length === 3) {
    params = LEGACY_SCRYPT_PARAMS;
    [, saltHex, keyHex] = parts;
  } else if (parts.length === 4) {
    const m = /^N=(\d+),r=(\d+),p=(\d+)$/.exec(parts[1] ?? '');
    if (!m) return undefined;
    params = { N: Number(m[1]), r: Number(m[2]), p: Number(m[3]) };
    [, , saltHex, keyHex] = parts;
  } else {
    return undefined;
  }
  if (!saltHex || !keyHex || !HEX.test(saltHex) || !HEX.test(keyHex)) return undefined;
  if (!plausible(params)) return undefined;
  return { params, salt: Buffer.from(saltHex, 'hex'), key: Buffer.from(keyHex, 'hex') };
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, SCRYPT_PARAMS);
  const { N, r, p } = SCRYPT_PARAMS;
  return `scrypt$N=${N},r=${r},p=${p}$${salt.toString('hex')}$${key.toString('hex')}`;
}

/**
 * Does the work of one password check at today's cost and throws it away, so a
 * sign-in for an email with no account takes as long as one with a wrong password.
 */
export async function burnPasswordCheck(password: string): Promise<void> {
  await scryptAsync(password, randomBytes(16), SCRYPT_PARAMS);
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parsed = parseHash(stored);
  if (!parsed) {
    // Spend the usual time even on an unreadable hash.
    await burnPasswordCheck(password);
    return false;
  }
  const actual = await scryptAsync(password, parsed.salt, parsed.params);
  return actual.length === parsed.key.length && timingSafeEqual(actual, parsed.key);
}

/** True when a stored hash was made at a different cost than today's (or can't be read). */
export function needsRehash(stored: string): boolean {
  const parsed = parseHash(stored);
  return !parsed || !sameParams(parsed.params, SCRYPT_PARAMS);
}
