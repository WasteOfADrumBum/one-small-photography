# Product principles: One Small Photography

What this product is for and how to decide when goals compete. Agents read this before changing behavior, scope or copy.

## Purpose

- OneSmallPhoto (https://photo.onesmall.company) is the personal photography portfolio of Joshua Small, made in the North Carolina Triad (Greensboro, High Point, Winston-Salem).
- Audience: people who want to see the work, other Triad photographers, and anyone who wants to talk gear, editing, music or code. The contact page says plainly that it is not a hire-me page.
- It also shows Joshua's engineering: the `/under-the-hood` page and the repo itself (tests, CI, recovery docs) are part of the showcase.
- One owner runs the private admin (`/admin`): albums, photos, gear list, tags and the contact inbox.

## Principles

Ranked: when two conflict, the higher one wins.

1. **Non-commercial.** No prices, packages, booking or sales, anywhere. This beats any feature or copy idea that would read as selling (README, ROADMAP preamble, `docs/RELEASE.md`).
2. **Free tiers, no card on file.** Vercel Hobby, Neon Free, Backblaze B2 free tier, Resend free plan. A feature that needs a paid plan waits (ROADMAP R-10 AI alt text is on hold for this reason).
3. **Owner data and visitor privacy first.** Contact notes and hidden photos stay private; uploads are re-encoded so camera GPS never reaches visitors; rate-limit rows hold a keyed hash, never an IP address.
4. **Accessible to everyone.** WCAG 2.2 AA, checked in CI, beats visual effects (motion is skipped under reduced motion).
5. **The photos are the point.** Dark, quiet chrome; fast, sharp images (three sizes, `srcset`, lazy loading after the first three).
6. **Provable quality.** Every claim in the docs has a test, a CI job or a dated evidence entry behind it.

## Scope

- In scope: public portfolio (home, portfolio, albums with a photo viewer, all photos, the Triad page, under the hood, contact), single-account admin, contact inbox with optional email heads-up, CDN purge on hide/delete, weekly encrypted DB backup, production smoke checks.
- Out of scope: selling, booking, client galleries, multiple users or roles, comments, newsletters, paid APIs, third-party trackers (analytics is Vercel Web Analytics, cookieless).

## Quality bar

- `npm run verify` and the full CI gate (`.github/workflows/ci.yml`, job "CI gate") pass, including browser and axe tests in Chromium.
- No regressions in the security suite (`e2e/security.spec.ts`, `src/test/xss.test.ts`, `src/test/release-guards.test.ts`).
- Docs updated with the behavior (`docs/`, ROADMAP status lines). Owner-facing steps written for a phone.
- Production smoke (`.github/workflows/production-smoke.yml`) green after merge.

## Decisions already made

- Domain, town, old repo and author email: decided 2026-10-26 (`docs/RELEASE.md`).
- Astro with React islands, Tailwind v4, Neon with Drizzle, B2 for photos; resizing happens in the browser and originals never leave the owner's computer.
- Single admin account created once through `/setup` with `SETUP_TOKEN`; the page turns itself off afterwards.
- Migrations run only on production builds; previews that can see a database fail (`docs/DEPLOYMENT.md`).
- `typescript` stays on 6.x for `astro check` and typescript-eslint; TS 7 runs as `typecheck:ts7` (`docs/typescript-7.md`).
- Accepted: a hidden photo stays reachable by exact URL for up to 30 days until the CDN purge token is set (ROADMAP R-3).

## Open questions

- Keep the one-sentence privacy notice on `/contact` as proposed in `docs/RELEASE.md`?
- When will `VERCEL_PURGE_TOKEN`, `BACKUP_DATABASE_URL` and `BACKUP_AGE_RECIPIENT` be set so R-2 and R-3 become active?
- Who does the screen reader and real-device pass in ROADMAP R-6, and on which devices?
- Should the contact form keep the 5-per-visitor and 20-per-hour sitewide caps, or change them once traffic is known?
