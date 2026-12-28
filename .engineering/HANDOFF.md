<!-- generated from .engineering/state.json (revision 14) -->

# Handoff: one-small-photography

Read this, then **verify against GitHub** (branch head, open PRs, CI) before continuing. Nothing below is independently verified.

- Checkpoint: revision 14, `handoff-refresh-2026-12-28`, 2026-12-28T16:14:09Z by Claude Code (claude-opus-5-5)
- Written by: a local edit that the agent then pushed; confirm the branch head matches
- Uncommitted work outside this checkpoint: **none**

## Continue with

Trust GitHub over this file. Context docs: docs/PRODUCT.md, docs/DESIGN.md, docs/SECURITY.md (threat model), .claude/skills/verify/SKILL.md. Protect main ruleset is active (checked 2026-12-28). Never run destructive tests against production.

## Unfinished

- Owner: set VERCEL_PURGE_TOKEN, BACKUP_DATABASE_URL and BACKUP_AGE_RECIPIENT in Vercel so CDN purge (R-3) and backups (R-2) switch on
- Owner: tag albums in the admin so the portfolio tag filter shows
- Owner: Vercel Web Analytics on, or remove webAnalytics from astro.config.mjs
- Owner: keep or drop the contact page privacy sentence (docs/RELEASE.md)
- Owner: screen reader and real-device pass (ROADMAP R-6)
- css-what audit exception expires 2027-01-12; recheck then

## Blockers

_none recorded_

## Decisions

- [human] Password recovery is an owner-run script against the database; no public reset or registration (Joshua Small's brief for the release)
- [agent] Off-site DB backup is a manual monthly owner step for v1; scheduled encrypted backup is ROADMAP R-2
- [agent] Sessions are excluded from backups; a restored site requires logging in again
- [agent] In-range dependency updates were not applied: they did not fix the build-time-only moderate advisories
- [agent] Default share image is a branded card (public/og-card.jpg); album pages keep their own cover photo
- [agent] Owner scripts print only a redacted message on failure, because Node's own error output can echo the database password
- [agent] Photos and albums get Move earlier/later buttons so reordering does not require dragging (WCAG 2.5.7)
- [agent] 20 moderate advisories are build or dev time only and have no non-downgrade fix; recorded as accepted risk pending the owner's decision
- [human] The verified database backup copy on K:\ stays unencrypted; the owner accepts the risk of exposing contact data and the admin password hash if someone accesses that drive (Joshua Small, project thread, 2026-11-03T16:10:42Z)
- [agent] Firefox/WebKit tests serve the built site over HTTPS with a throwaway certificate because WebKit refuses Secure cookies on http://localhost; the PR suite stays on HTTP
- [agent] GitHub dependency review removed from CI until the owner turns on the Dependency graph; the npm audit policy covers the lockfile meanwhile

## Constraints

- Non-commercial showcase: no prices, packages, booking or sales
- Free tiers only, no card on file (Vercel Hobby, Neon Free, B2 free, Resend free)
- Never run destructive tests against production; restores only into new empty databases
- Release approval belongs to Joshua Small

## Unresolved decisions

- Keep or drop the contact page privacy sentence (owner)
- Vercel Web Analytics on or off (owner)
- Contact form caps (5 per visitor, 20 per hour) once traffic is known
