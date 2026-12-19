import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { photoCacheTag, purgePhotos } from './cdn-purge';

const fetchMock = vi.fn();
const env = { VERCEL_PURGE_TOKEN: 'test-token', VERCEL_PROJECT_ID: 'prj_test' };
const ids = (n: number) =>
  Array.from({ length: n }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`);

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchMock.mockReset();
});

describe('purging hidden photos from the CDN', () => {
  it('deletes the photo tags through the REST API, for production', async () => {
    const [id] = ids(1);
    expect(await purgePhotos([id!], env)).toBe('purged');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe(
      'https://api.vercel.com/v1/edge-cache/dangerously-delete-by-tags',
    );
    expect(parsed.searchParams.get('projectIdOrName')).toBe('prj_test');
    expect(parsed.searchParams.has('teamId')).toBe(false);
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer test-token');
    expect(JSON.parse(init.body as string)).toEqual({
      tags: [photoCacheTag(id!)],
      target: 'production',
    });
  });

  it('names the team when one is set, and targets previews from a preview', async () => {
    await purgePhotos(ids(1), { ...env, VERCEL_PURGE_TEAM_ID: 'team_x', VERCEL_ENV: 'preview' });
    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(new URL(url).searchParams.get('teamId')).toBe('team_x');
    expect(JSON.parse(init.body as string).target).toBe('preview');
  });

  it('sends at most 16 tags per call', async () => {
    await purgePhotos(ids(33), env);
    const sizes = fetchMock.mock.calls.map(([, init]) => {
      const body = JSON.parse((init as RequestInit).body as string) as { tags: string[] };
      return body.tags.length;
    });
    expect(sizes).toEqual([16, 16, 1]);
  });

  it('does nothing but log when the token or project is missing', async () => {
    expect(await purgePhotos(ids(2), {})).toBe('skipped');
    expect(await purgePhotos(ids(2), { VERCEL_PURGE_TOKEN: 'x' })).toBe('skipped');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(expect.stringMatching(/VERCEL_PURGE_TOKEN/));
  });

  it('never throws: a refusal or a network failure is logged without the token', async () => {
    fetchMock.mockResolvedValueOnce(new Response('nope', { status: 403 }));
    expect(await purgePhotos(ids(1), env)).toBe('failed');
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    expect(await purgePhotos(ids(1), env)).toBe('failed');
    const logged = vi.mocked(console.error).mock.calls.flat().join(' ');
    expect(logged).toContain('403');
    expect(logged).not.toContain('test-token');
  });

  it('skips the call when there is nothing to purge', async () => {
    expect(await purgePhotos([], env)).toBe('purged');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
