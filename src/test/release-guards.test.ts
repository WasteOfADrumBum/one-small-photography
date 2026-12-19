/**
 * Guards for things that live outside the app code: the static-page headers in
 * vercel.json and the read-only production smoke checks.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SECURITY_HEADERS } from '@/middleware';
import { runSmoke } from '../../scripts/lib/smoke.mjs';
import { cspProblems } from '../../scripts/lib/csp-check.mjs';
import { cspHash, JS_FLAG_HASH, JS_FLAG_SCRIPT } from '@/lib/inline-scripts.mjs';

describe('vercel.json', () => {
  it('gives prerendered pages the same security headers as the middleware', () => {
    const config = JSON.parse(readFileSync('vercel.json', 'utf8')) as {
      headers: { source: string; headers: { key: string; value: string }[] }[];
    };
    const all = config.headers.find((h) => h.source === '/(.*)');
    expect(Object.fromEntries(all!.headers.map((h) => [h.key, h.value]))).toEqual(SECURITY_HEADERS);
  });
});

describe('script Content-Security-Policy (R-1)', () => {
  const meta = (scriptSrc: string) =>
    `<meta http-equiv="content-security-policy" content="${scriptSrc}; style-src 'self'">`;
  const flag = `<script>${JS_FLAG_SCRIPT}</script>`;
  const self = "script-src 'self'";

  it('allows the inline head script by the hash astro.config.mjs uses', () => {
    expect(JS_FLAG_HASH).toBe(cspHash(JS_FLAG_SCRIPT));
    expect(cspProblems(meta(`${self} '${JS_FLAG_HASH}'`) + flag)).toEqual([]);
  });

  it('ignores data blocks and external scripts', () => {
    const data = '<script type="application/ld+json">{"a":1}</script>';
    const external = '<script type="module" src="/_astro/a.js"></script>';
    expect(cspProblems(meta(self) + data + external)).toEqual([]);
  });

  it('reports a missing policy, unsafe-inline and an unhashed inline script', () => {
    expect(cspProblems('<p>hi</p>')).toEqual([
      "no script-src in the page's Content-Security-Policy",
    ]);
    expect(cspProblems(meta(`${self} 'unsafe-inline'`))).toEqual([
      "script-src allows 'unsafe-inline'",
    ]);
    expect(cspProblems(meta(self) + '<script>alert(1)</script>')).toEqual([
      'inline script not allowed by the CSP: alert(1)',
    ]);
  });

  it('reads a policy sent as a header, as on server-rendered pages', () => {
    const header = `frame-ancestors 'none'; ${self} '${JS_FLAG_HASH}'`;
    expect(cspProblems(flag, header)).toEqual([]);
    expect(cspProblems(flag, "frame-ancestors 'none'")).toEqual([
      "no script-src in the page's Content-Security-Policy",
    ]);
    // With two policies, each one has to allow the script.
    expect(cspProblems(meta(`${self} '${JS_FLAG_HASH}'`) + flag, self)).toHaveLength(1);
  });

  it('reads the policy when the attribute quotes are HTML-escaped', () => {
    const escaped = meta(`${self} '${JS_FLAG_HASH}'`).replaceAll("'", '&#39;');
    expect(cspProblems(escaped + flag)).toEqual([]);
  });
});

describe('production smoke checks', () => {
  const secure = {
    'x-frame-options': 'DENY',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "frame-ancestors 'none'",
    'referrer-policy': 'strict-origin-when-cross-origin',
  };
  const photo = '/img/0c492119-1fda-4d8e-b04c-c19568abd958/sm.webp';

  /** A pretend site; `broken` swaps in a bad answer for one path. */
  function site(broken: Record<string, Response> = {}) {
    const methods: string[] = [];
    const fetchImpl = async (url: URL, init: RequestInit = {}) => {
      methods.push(init.method ?? 'GET');
      const path = url.pathname;
      if (broken[path]) return broken[path];
      const page = (body: string, status = 200) => new Response(body, { status, headers: secure });
      if (path === '/')
        return page(
          `<meta http-equiv="content-security-policy" content="script-src '${JS_FLAG_HASH}'">` +
            '<title>OneSmallPhoto</title>' +
            '<link rel="canonical" href="https://photo.onesmall.company/">' +
            `<script>${JS_FLAG_SCRIPT}</script>`,
        );
      if (path === '/portfolio') return page(`<a href="/portfolio/dusty"><img src="${photo}"></a>`);
      if (path === '/portfolio/dusty')
        return new Response(
          '<link rel="canonical" href="https://photo.onesmall.company/portfolio/dusty"><button data-gallery-item>',
          { headers: { ...secure, 'cache-control': 'no-cache, no-store, must-revalidate' } },
        );
      if (path === '/version.json') return new Response('{"commit":"abc123"}');
      if (path === '/api/contact')
        return new Response('{"error":"Add your name."}', {
          status: init.method === 'POST' ? 400 : 404,
        });
      if (path === photo)
        return new Response('x', {
          headers: { 'content-type': 'image/webp', 'cache-control': 'public, max-age=86400' },
        });
      if (path === '/contact') return page('hello');
      if (path === '/admin' || path === '/setup')
        return new Response(null, { status: 302, headers: { location: '/login?next=/admin' } });
      if (path === '/api/admin/albums')
        return new Response('', { status: init.method === 'POST' ? 403 : 401 });
      if (path === '/robots.txt') return page('ok');
      if (path === '/sitemap.xml') return page('https://photo.example/');
      return page('nope', 404);
    };
    return { fetchImpl: fetchImpl as unknown as typeof fetch, methods };
  }

  it('passes against a healthy site and only reads, apart from one refused POST', async () => {
    const { fetchImpl, methods } = site();
    const results = await runSmoke('https://photo.example', fetchImpl, {
      expectedCommit: 'abc123',
      hiddenPaths: ['/portfolio/a-hidden-album'],
    });
    expect(results.filter((r) => !r.ok)).toEqual([]);
    expect(results).toHaveLength(14);
    // Two POSTs, both refused before anything is saved: a cross-site admin write and an empty note.
    expect(methods.filter((m) => m !== 'GET')).toEqual(['POST', 'POST']);
  });

  it('fails when the live site is a different build than the one deployed', async () => {
    const { fetchImpl } = site();
    const results = await runSmoke('https://photo.example', fetchImpl, {
      expectedCommit: 'def456',
    });
    expect(results.find((r) => !r.ok)?.name).toBe('the live site is the expected build');
  });

  it("accepts Vercel's default 404 headers, but not a 404 that shared caches keep", async () => {
    const unknownPhoto = '/img/00000000-0000-4000-8000-000000000000/sm.webp';
    const vercelDefault = site({
      [unknownPhoto]: new Response('Not found', {
        status: 404,
        headers: { 'cache-control': 'public, max-age=0, must-revalidate' },
      }),
    });
    const okResults = await runSmoke('https://photo.example', vercelDefault.fetchImpl, {});
    expect(okResults.filter((r) => !r.ok)).toEqual([]);
    const cached = site({
      [unknownPhoto]: new Response('Not found', {
        status: 404,
        headers: { 'cache-control': 'public, s-maxage=600' },
      }),
    });
    const bad = await runSmoke('https://photo.example', cached.fetchImpl, {});
    expect(bad.filter((r) => !r.ok).map((r) => r.name)).toEqual([
      'unknown and known-hidden addresses answer 404, never publicly cached',
    ]);
  });

  it('fails when a known hidden address is served', async () => {
    const { fetchImpl } = site({ '/portfolio/oops': new Response('<html>', { status: 200 }) });
    const results = await runSmoke('https://photo.example', fetchImpl, {
      hiddenPaths: ['/portfolio/oops'],
    });
    expect(results.filter((r) => !r.ok).map((r) => r.name)).toEqual([
      'unknown and known-hidden addresses answer 404, never publicly cached',
    ]);
  });

  it('reports an open admin API, missing headers and a hidden-photo style 404', async () => {
    const { fetchImpl } = site({
      '/api/admin/albums': new Response('[]', { status: 200 }),
      '/contact': new Response('hello'),
      [photo]: new Response('Not found', { status: 404 }),
    });
    const failed = (await runSmoke('https://photo.example', fetchImpl)).filter((r) => !r.ok);
    expect(failed.map((r) => r.name)).toEqual([
      'a published photo is served and cached',
      'static pages carry security headers',
      'admin API refuses visitors',
      'admin API refuses cross-site writes',
    ]);
  });
});

describe('photo storage audit', () => {
  it('finds photos missing files and files with no photo', async () => {
    const { comparePhotoStorage } = await import('../../scripts/lib/photo-audit.mjs');
    const report = comparePhotoStorage(
      [
        { id: 'a', format: 'webp' },
        { id: 'b', format: 'jpg' },
      ],
      [
        'photos/a/sm.webp',
        'photos/a/md.webp',
        'photos/a/lg.webp',
        'photos/b/sm.jpg',
        'photos/z/sm.webp',
      ],
    );
    expect(report).toEqual({
      photos: 2,
      files: 5,
      missing: [{ id: 'b', sizes: ['md', 'lg'] }],
      orphans: ['z'],
    });
  });
});
