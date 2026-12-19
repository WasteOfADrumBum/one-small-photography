import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db/client';
import { albums, photos } from '@/db/schema';
import { photoCacheTag } from '@/lib/cdn-purge';
import { getPhoto, isPhotoSize, photoKey } from '@/lib/storage';
import { copyrightXmp, embedXmp } from '@/lib/xmp';

export const prerender = false;

// Never cached anywhere: a photo that is hidden now may be published later, and
// its address must work as soon as it is. (Without this, Vercel adds its own
// default `public, max-age=0, must-revalidate`.)
const notFound = () =>
  new Response('Not found', { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
const xmp = copyrightXmp();

/**
 * Streams a photo from the private B2 bucket. Published photos are cached on
 * Vercel's CDN, so B2 is only read once per photo size per cache period; hiding
 * or deleting one purges those copies by its cache tag.
 * Hidden photos are only shown to you while logged in. Each file goes out with
 * the copyright tags from `copyright.ts` embedded (see `xmp.ts`).
 */
export const GET: APIRoute = async ({ params, locals }) => {
  const id = z.uuid().safeParse(params.id);
  const match = /^(sm|md|lg)\.(webp|jpg)$/.exec(params.file ?? '');
  if (!id.success || !match || !isPhotoSize(match[1]!)) return notFound();

  const [row] = await db()
    .select({
      format: photos.format,
      photoPublished: photos.published,
      albumPublished: albums.published,
    })
    .from(photos)
    .innerJoin(albums, eq(photos.albumId, albums.id))
    .where(eq(photos.id, id.data));
  if (!row || row.format !== match[2]) return notFound();

  const isPublic = row.photoPublished && row.albumPublished;
  if (!isPublic && !locals.user) return notFound();

  const file = await getPhoto(photoKey(id.data, match[1], row.format));
  if (!file) return notFound();

  const headers: Record<string, string> = {
    'Content-Type': file.contentType,
    'Cache-Control': isPublic
      ? 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400'
      : 'private, no-store',
  };
  // Lets hiding or deleting the photo drop every cached size at once (src/lib/cdn-purge.ts).
  if (isPublic) headers['Vercel-Cache-Tag'] = photoCacheTag(id.data);
  return new Response(embedXmp(file.body, row.format, xmp) as BodyInit, { headers });
};
