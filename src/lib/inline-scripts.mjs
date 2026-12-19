// The one script the site writes inline (in BaseLayout's <head>), kept here so
// astro.config.mjs can allow exactly this text in the Content-Security-Policy.
// Astro hashes the scripts it bundles itself, but not `is:inline` ones; see
// ROADMAP R-1 and docs/DEPLOYMENT.md. Changing this text changes the hash
// automatically, because both come from the same string.
import { createHash } from 'node:crypto';

/** Marks the page as scripted before first paint, so reveal styles don't flash. */
export const JS_FLAG_SCRIPT = "document.documentElement.classList.add('js');";

/**
 * The CSP source for an inline script: `sha256-` and the base64 SHA-256 of its exact text.
 * @param {string} text
 * @returns {`sha256-${string}`}
 */
export const cspHash = (text) => `sha256-${createHash('sha256').update(text).digest('base64')}`;

export const JS_FLAG_HASH = cspHash(JS_FLAG_SCRIPT);
