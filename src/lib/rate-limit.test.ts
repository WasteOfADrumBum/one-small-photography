import { describe, expect, it } from 'vitest';
import { networkOf, visitorKey } from './rate-limit';

describe('who counts as one visitor', () => {
  it('is the IPv4 address, also when written as IPv4-mapped IPv6', () => {
    expect(networkOf('203.0.113.7')).toBe('203.0.113.7');
    expect(networkOf('::ffff:203.0.113.7')).toBe('203.0.113.7');
  });

  it('is the /64 for IPv6, however the address is written', () => {
    expect(networkOf('2001:db8:1:2::1')).toBe('2001:0db8:0001:0002::/64');
    expect(networkOf('2001:DB8:1:2:aaaa:bbbb:cccc:dddd')).toBe('2001:0db8:0001:0002::/64');
    expect(networkOf('2001:db8::1')).toBe('2001:0db8:0000:0000::/64');
    expect(networkOf('::1')).toBe('0000:0000:0000:0000::/64');
  });

  it('groups anything unreadable together', () => {
    expect(networkOf(undefined)).toBe('unknown');
    expect(networkOf('')).toBe('unknown');
    expect(networkOf('not an address')).toBe('unknown');
  });

  it('is stored as a short hash, never the address', () => {
    const key = visitorKey('203.0.113.7');
    expect(key).toMatch(/^[0-9a-f]{32}$/);
    expect(visitorKey('::ffff:203.0.113.7')).toBe(key);
    expect(visitorKey('203.0.113.8')).not.toBe(key);
  });
});
