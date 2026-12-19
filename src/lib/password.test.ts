import { describe, expect, it } from 'vitest';
import { hashPassword as scriptHash } from '../../scripts/lib/admin-password.mjs';
import {
  LEGACY_SCRYPT_PARAMS,
  SCRYPT_MAXMEM,
  SCRYPT_PARAMS,
  hashPassword,
  needsRehash,
  parseHash,
  verifyPassword,
} from './password';

const PASSWORD = 'a long enough password';
/** Made the old way (N=2^14, no stored parameters), as every hash was before 2026-12. */
const LEGACY_HASH =
  'scrypt$00112233445566778899aabbccddeeff$' +
  '7dd63c2a3147d679a4ff974fa77f6c1d0fb26b98b2f3f2f86ff913b6ad34c417' +
  'af4d3c6ceb2130236fea0d6f85daa9300546790c6b2cd2fc52aaad54f3ae8856';

describe('password hashing', () => {
  it("uses OWASP's scrypt cost with enough memory allowed for it", () => {
    expect(SCRYPT_PARAMS).toEqual({ N: 2 ** 17, r: 8, p: 1 });
    expect(SCRYPT_MAXMEM).toBeGreaterThanOrEqual(128 * SCRYPT_PARAMS.N * SCRYPT_PARAMS.r * 1.5);
  });

  it('stores the cost with each new hash and checks it', async () => {
    const stored = await hashPassword(PASSWORD);
    expect(stored).toMatch(/^scrypt\$N=131072,r=8,p=1\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
    expect(await verifyPassword(PASSWORD, stored)).toBe(true);
    expect(await verifyPassword('a wrong password!', stored)).toBe(false);
    expect(needsRehash(stored)).toBe(false);
  });

  it('still accepts hashes made the old way, and marks them for an upgrade', async () => {
    expect(parseHash(LEGACY_HASH)?.params).toEqual(LEGACY_SCRYPT_PARAMS);
    expect(await verifyPassword(PASSWORD, LEGACY_HASH)).toBe(true);
    expect(await verifyPassword('a wrong password!', LEGACY_HASH)).toBe(false);
    expect(needsRehash(LEGACY_HASH)).toBe(true);
  });

  it('marks a hash made at another stored cost for an upgrade', () => {
    const older = LEGACY_HASH.replace('scrypt$', 'scrypt$N=65536,r=8,p=1$');
    expect(parseHash(older)?.params).toEqual({ N: 65536, r: 8, p: 1 });
    expect(needsRehash(older)).toBe(true);
  });

  it('refuses unreadable hashes and costs that could exhaust the server', async () => {
    const salt = '00112233445566778899aabbccddeeff';
    for (const bad of [
      '',
      'bcrypt$x$y',
      'scrypt$only-two',
      `scrypt$N=131072,r=8,p=1$${salt}`,
      `scrypt$N=131072,r=8,p=1$${salt}$not-hex`,
      `scrypt$N=100000,r=8,p=1$${salt}$abcd`, // not a power of two
      `scrypt$N=4194304,r=8,p=1$${salt}$abcd`, // 2^22: 4 GiB of memory
      `scrypt$N=131072,r=64,p=1$${salt}$abcd`,
      `scrypt$N=131072,r=8,p=99$${salt}$abcd`,
      `scrypt$N=131072;r=8;p=1$${salt}$abcd`,
    ]) {
      expect(parseHash(bad), bad).toBeUndefined();
      expect(needsRehash(bad)).toBe(true);
    }
    expect(await verifyPassword(PASSWORD, 'garbage')).toBe(false);
  });

  it('agrees with the owner reset script', async () => {
    const fromScript = (await scriptHash(PASSWORD)) as string;
    expect(fromScript.split('$').slice(0, 2)).toEqual(['scrypt', 'N=131072,r=8,p=1']);
    expect(await verifyPassword(PASSWORD, fromScript)).toBe(true);
    expect(needsRehash(fromScript)).toBe(false);
  });
});
