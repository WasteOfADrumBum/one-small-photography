// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import vercel from '@astrojs/vercel';
import tailwindcss from '@tailwindcss/vite';
import { JS_FLAG_HASH } from './src/lib/inline-scripts.mjs';

// Production always builds for Vercel. The browser tests build the same app with
// Astro's Node adapter instead (OSP_ADAPTER=node, see docs/TESTING.md), because
// Vercel's output can't be served locally; routes, middleware, cookies and API
// handlers are the same code either way.
// The Node adapter is a dev dependency, loaded only for those test builds.
if (process.env.OSP_ADAPTER === 'node' && process.env.VERCEL)
  throw new Error('OSP_ADAPTER=node is for local browser-test builds only; unset it on Vercel.');
const adapter =
  process.env.OSP_ADAPTER === 'node'
    ? (await import('@astrojs/node')).default({ mode: 'standalone' })
    : vercel();

// Pages are prerendered by default; admin and API routes opt into
// on-demand rendering with `export const prerender = false`.
export default defineConfig({
  site: 'https://photo.onesmall.company',
  adapter,
  integrations: [react()],
  // Script CSP (ROADMAP R-1). Astro writes a <meta http-equiv="content-security-policy">
  // into every page: script-src is 'self' plus the hashes of the scripts Astro emits
  // (island hydration, bundled scripts) and of our one inline script, with no
  // 'unsafe-inline'. style-src keeps 'unsafe-inline' on purpose: Gallery's aspect-ratio
  // and the admin's drag-and-drop use style attributes, and styles can't run code.
  // The framing, plugin, <base> and form rules stay in the HTTP header (vercel.json and
  // src/middleware.ts), because a <meta> CSP can't carry frame-ancestors. Browsers
  // enforce both policies together. Not active under `astro dev`; test with a build.
  security: {
    csp: {
      scriptDirective: {
        resources: ["'self'"],
        hashes: [JS_FLAG_HASH],
      },
      styleDirective: {
        resources: ["'self'", "'unsafe-inline'"],
      },
    },
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
