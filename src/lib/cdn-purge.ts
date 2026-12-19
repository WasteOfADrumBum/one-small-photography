/**
 * Drops a photo's copies from Vercel's CDN when it's hidden or deleted (ROADMAP R-3),
 * so its address stops working at once instead of up to 30 days later.
 *
 * Published photos go out with a `Vercel-Cache-Tag: photo-<id>` header (see
 * src/pages/img/[id]/[file].ts); this deletes that tag through Vercel's REST API, so
 * the next request goes back to the site, which answers 404. Deleting rather than
 * invalidating matters: an invalidated entry is still served once while it refreshes.
 *
 * Needs VERCEL_PURGE_TOKEN (a Vercel access token for this project's team). Without
 * it, or off Vercel, it logs that the purge was skipped and does nothing else. It
 * never throws: a failed purge is logged and the admin action still succeeds.
 */

const API = 'https://api.vercel.com/v1/edge-cache/dangerously-delete-by-tags';
/** Vercel takes at most 16 tags per call. */
const TAGS_PER_CALL = 16;
const TIMEOUT_MS = 5000;

export const photoCacheTag = (photoId: string) => `photo-${photoId}`;

export type PurgeResult = 'purged' | 'skipped' | 'failed';

type PurgeEnv = {
  VERCEL_PURGE_TOKEN?: string;
  VERCEL_PROJECT_ID?: string;
  VERCEL_PURGE_TEAM_ID?: string;
  VERCEL_ENV?: string;
};

export async function purgePhotos(
  photoIds: string[],
  env: PurgeEnv = process.env,
): Promise<PurgeResult> {
  if (photoIds.length === 0) return 'purged';
  const token = env.VERCEL_PURGE_TOKEN;
  const project = env.VERCEL_PROJECT_ID;
  if (!token || !project) {
    console.warn(
      `CDN purge skipped for ${photoIds.length} photo(s): ` +
        `${token ? 'VERCEL_PROJECT_ID' : 'VERCEL_PURGE_TOKEN'} is not set.`,
    );
    return 'skipped';
  }
  const query = new URLSearchParams({ projectIdOrName: project });
  if (env.VERCEL_PURGE_TEAM_ID) query.set('teamId', env.VERCEL_PURGE_TEAM_ID);
  const target = env.VERCEL_ENV === 'preview' ? 'preview' : 'production';
  const tags = photoIds.map(photoCacheTag);

  let result: PurgeResult = 'purged';
  for (let i = 0; i < tags.length; i += TAGS_PER_CALL) {
    try {
      const res = await fetch(`${API}?${query}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ tags: tags.slice(i, i + TAGS_PER_CALL), target }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) {
        // The status only: the body could echo request details.
        console.error(`CDN purge failed: Vercel answered ${res.status}.`);
        result = 'failed';
      }
    } catch (err) {
      console.error('CDN purge failed:', (err as Error).name);
      result = 'failed';
    }
  }
  return result;
}
