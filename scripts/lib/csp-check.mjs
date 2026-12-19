// Checks a built HTML page against its own <meta> Content-Security-Policy
// (ROADMAP R-1): the page must carry a script-src without 'unsafe-inline', and
// every inline script the browser would run must be allowed by its hash.
// Used by scripts/ci/check-build-output.mjs on every prerendered page.
import { createHash } from 'node:crypto';

/** Script types a browser runs (anything else, such as JSON-LD, is data). */
const RUNNABLE = new Set(['', 'module', 'text/javascript', 'application/javascript', 'importmap']);

const decode = (s) =>
  s
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&quot;|&#34;|&#x22;/gi, '"')
    .replace(/&amp;/g, '&');

const attr = (attrs, name) => {
  const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(attrs);
  return m ? decode(m[1] ?? m[2] ?? m[3] ?? '') : undefined;
};

/** The <meta http-equiv="content-security-policy"> value, or undefined. */
export function metaCsp(html) {
  for (const [, attrs] of html.matchAll(/<meta\b([^>]*)>/gi)) {
    if (attr(attrs, 'http-equiv')?.toLowerCase() === 'content-security-policy')
      return attr(attrs, 'content');
  }
  return undefined;
}

/** The script-src directives in a set of policies (a header may hold several, comma-separated). */
const scriptSources = (...policies) =>
  policies
    .flatMap((p) => (p ?? '').split(/[;,]/))
    .map((d) => d.trim())
    .filter((d) => /^script-src\s/i.test(d));

/**
 * The problems with one page, as short sentences (empty when it's fine). Astro puts
 * the policy in a <meta> tag on prerendered pages and may send it as a header on
 * server-rendered ones, so pass the response's header too when there is one.
 */
export function cspProblems(html, headerPolicy = '') {
  const directives = scriptSources(metaCsp(html), headerPolicy);
  if (directives.length === 0) return ["no script-src in the page's Content-Security-Policy"];
  const problems = [];
  if (directives.some((d) => d.includes("'unsafe-inline'")))
    problems.push("script-src allows 'unsafe-inline'");
  for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\b[^>]*>/gi)) {
    if (attr(attrs, 'src') !== undefined) continue;
    if (!RUNNABLE.has((attr(attrs, 'type') ?? '').toLowerCase())) continue;
    const hash = `'sha256-${createHash('sha256').update(body).digest('base64')}'`;
    // Every policy the browser enforces has to allow it.
    if (!directives.every((d) => d.includes(hash)))
      problems.push(`inline script not allowed by the CSP: ${body.slice(0, 60)}`);
  }
  return problems;
}
