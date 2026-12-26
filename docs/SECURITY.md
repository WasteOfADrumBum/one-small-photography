# Threat model: One Small Photography

What this project protects, from whom, and how. Agents use it to calibrate security work: keep every control listed here, and do not add friction for threats marked accepted or out of scope. Vulnerability reporting: see the root [`SECURITY.md`](../SECURITY.md).

## System summary

- Astro site (React islands) on Vercel Hobby at https://photo.onesmall.company. Public pages are prerendered; `/admin`, `/api/*`, `/login`, `/setup` and `/img/*` render on demand.
- Neon Postgres through Drizzle (`src/db/schema.ts`): users, sessions, albums, photos, cameras, lenses, messages, rate_limits.
- Photos in a private Backblaze B2 bucket, streamed through `src/pages/img/[id]/[file].ts` and cached on Vercel's CDN.
- Optional Resend email for contact notes (`src/lib/notify.ts`) and optional Vercel cache purge (`src/lib/cdn-purge.ts`).
- GitHub Actions for CI, production smoke, weekly cross-browser tests and an encrypted weekly DB backup. No LLM or AI service is called.

## Assets

| Asset                                   | Why it matters                                     |
| --------------------------------------- | -------------------------------------------------- |
| Admin account and sessions              | Full control of albums, photos and the inbox       |
| Contact messages (name, email, body)    | Visitors' personal data                            |
| Hidden or unpublished photos and albums | Owner chooses who sees them                        |
| Neon, B2, Resend, Vercel credentials    | Access to data, storage, email sending and the CDN |
| Encrypted DB backup artifacts           | Contain all data if decrypted                      |
| Repo, workflows and lockfile            | Path to the live site through CI and Vercel        |

## Actors

- Anonymous visitor or bot: public pages, `/img/*`, `/api/contact`, `/login`, `/setup` (useful only before the account exists and with the token).
- Signed-in owner: everything under `/admin` and `/api/admin/*`.
- Another website the owner visits while signed in (cross-site requests).
- Compromised npm package or GitHub Action.
- Pull request author (public repo): code runs in CI with a read-only token.

## Entry points and trust boundaries

- `POST /api/contact` (JSON, `src/pages/api/contact.ts`).
- Login and setup form posts (`src/pages/login.astro`, `src/pages/setup.astro`).
- Admin JSON and multipart APIs under `src/pages/api/admin/`, including photo upload (`albums/[id]/photos.ts`).
- Photo requests `GET /img/<uuid>/<size>.<ext>`.
- Text the owner types (album titles, descriptions, alt text) rendered on public pages.
- EXIF and file bytes from uploaded images.
- Workflow triggers: `pull_request`, `deployment_status`, `schedule`, `workflow_dispatch`.

## Threats and controls

| Threat                                     | Control                                                                                                                                                    | Enforced in                                                                                                  | Status                               |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| Anonymous access to admin pages or APIs    | Middleware redirects pages to `/login` and answers 401 on `/api/admin/*`                                                                                   | `src/middleware.ts`, `src/middleware.test.ts`                                                                | in place                             |
| Session theft or forgery                   | 32-byte random token, only its SHA-256 stored; httpOnly, Secure in production, SameSite=Lax, 30-day expiry; logout deletes the row                         | `src/lib/auth.ts`                                                                                            | in place                             |
| Password guessing and lockout abuse        | scrypt hashes with rehash on login; per-visitor limit (5 misses / 15 min) before an account-wide lock (25 / 15 min); timing-equal check for unknown emails | `src/lib/auth.ts`, `src/lib/password.ts`, `src/lib/rate-limit.ts`                                            | in place                             |
| Cross-site request forgery                 | Origin must match on every mutating `/api/*` call; Astro checks Origin on form posts                                                                       | `src/middleware.ts`, `e2e/security.spec.ts`                                                                  | in place                             |
| Takeover through `/setup`                  | Needs `SETUP_TOKEN` (constant-time compare); redirects once any user exists                                                                                | `src/pages/setup.astro`                                                                                      | in place                             |
| Open redirect after login                  | `next` only forwards to admin pages                                                                                                                        | `src/pages/login.astro`, `e2e/security.spec.ts`                                                              | in place                             |
| Stored XSS from album or photo text        | Astro escapes output; script CSP with hashes and no `'unsafe-inline'`; header CSP blocks framing, plugins, `<base>`, off-site forms                        | `astro.config.mjs`, `src/middleware.ts`, `vercel.json`, `src/test/xss.test.ts`                               | in place                             |
| Clickjacking                               | `frame-ancestors 'none'` and `X-Frame-Options: DENY`                                                                                                       | `vercel.json`, `src/middleware.ts`                                                                           | in place                             |
| Hidden photos leaking                      | `/img` serves unpublished photos only to the signed-in owner with `private, no-store`                                                                      | `src/pages/img/[id]/[file].ts`                                                                               | in place                             |
| Hidden photo still on the CDN after hiding | Cache tag purge on hide, delete or move; dormant until the purge token is set                                                                              | `src/lib/cdn-purge.ts`                                                                                       | partial                              |
| Path traversal through photo URLs          | UUID and size/format regex before any storage lookup                                                                                                       | `src/pages/img/[id]/[file].ts`, `e2e/security.spec.ts`                                                       | in place                             |
| Malicious or oversized uploads             | Admin only; 4 MB per file; format sniffed from bytes; metadata stripped (GPS never served); EXIF fields schema-limited                                     | `src/pages/api/admin/albums/[id]/photos.ts`, `src/lib/image-type.ts`, `src/lib/strip-metadata.ts`            | in place                             |
| Contact spam and free-tier exhaustion      | Zod limits; honeypot; 5 notes/hour per visitor, 20/hour sitewide                                                                                           | `src/pages/api/contact.ts`, `src/lib/messages.ts`                                                            | in place                             |
| Visitor IPs stored                         | Rate-limit keys are an HMAC of the network prefix, pruned after a day, left out of backups                                                                 | `src/lib/rate-limit.ts`                                                                                      | in place                             |
| Email API key sent elsewhere               | Resend URL override accepted only for localhost and ignored on Vercel                                                                                      | `src/lib/notify.ts`                                                                                          | in place                             |
| Preview build touching production data     | Previews never migrate; a preview that can see `DATABASE_URL` fails unless marked isolated                                                                 | `scripts/migrate.mjs`, `scripts/lib/migrate-plan.mjs`                                                        | in place                             |
| Backup leak from a public repo             | Read-only DB role (job refuses a writable one); only the `age`-encrypted archive is uploaded; plaintext shredded                                           | `.github/workflows/db-backup.yml`, `scripts/ci/encrypted-backup.sh`                                          | in place (dormant until secrets set) |
| Workflow injection or token abuse          | Actions pinned to SHAs; default `contents: read`; `persist-credentials: false`; untrusted values via env only; actionlint and zizmor                       | `.github/workflows/*.yml`, `scripts/ci/workflow-lint.sh`                                                     | in place                             |
| Vulnerable or malicious dependencies       | Lockfile with `npm ci`; audit policy fails on high/critical and on expired exceptions; Dependabot weekly; CodeQL `security-extended`                       | `scripts/ci/audit-policy.mjs`, `security/audit-exceptions.json`, `.github/dependabot.yml`, `.github/codeql/` | in place                             |
| Secrets committed                          | gitleaks over full history in CI                                                                                                                           | `scripts/ci/secret-scan.sh`, `.gitleaks.toml`                                                                | in place                             |
| Unreviewed changes reaching production     | "Protect main" ruleset and the single required "CI gate" check                                                                                             | `.github/rulesets/protect-main.json`, `.github/workflows/ci.yml`                                             | in place                             |

## Secrets and configuration

- Vercel project environment variables (Production scope only): `DATABASE_URL`, `B2_KEY_ID`, `B2_APPLICATION_KEY`, `B2_BUCKET`, `B2_ENDPOINT`, `SETUP_TOKEN`, `RESEND_API_KEY`, `CONTACT_TO_EMAIL`, optional `CONTACT_FROM_EMAIL`, `VERCEL_PURGE_TOKEN`, `VERCEL_PURGE_TEAM_ID`. `PREVIEW_DATABASE_ISOLATED` is only for a Preview scope with its own database (none today). Vercel supplies `VERCEL_ENV`, `VERCEL_PROJECT_ID`, `VERCEL_GIT_COMMIT_SHA`.
- GitHub Actions: secret `BACKUP_DATABASE_URL` (read-only role) and repository variable `BACKUP_AGE_RECIPIENT` (a public key). CI never receives production credentials.
- Local and test only: `TEST_DATABASE_URL`, `E2E_DATABASE_URL`, `STORAGE_DIR`, `OSP_ADAPTER`, `RESEND_API_URL`. Names are listed in `.env.example`; values never go in the repo.

## Accepted risks

- A photo hidden after it was cached stays reachable by exact URL for up to 30 days on the CDN until `VERCEL_PURGE_TOKEN` is set, and up to a day in a browser that already loaded it. Reason: protects B2's free egress. Review when the token is added.
- Build-time-only npm advisories listed in `security/audit-exceptions.json`, each with an owner and an expiry date (the policy fails when one expires).
- `style-src` keeps `'unsafe-inline'` (style attributes cannot run script). Review if a hash-based style policy becomes practical in Astro.
- Neon Free keeps only 6 hours of history; weekly encrypted backups cover the gap once the owner sets the secrets.

## Out of scope

- Denial of service and volume attacks (free tiers; Vercel's platform protections only).
- Compromise of Vercel, Neon, Backblaze, Resend or GitHub themselves, or of the owner's devices and accounts.
- Social engineering and phishing.

## Guidance for agents

- Free to change without extra review: page copy and layout, styles within `src/styles/global.css` tokens, new tests, docs, public read-only features that touch no auth, storage or headers.
- Never weaken: middleware auth and Origin checks, session cookie flags, password hashing and rate limits, the script CSP and security headers, `/img` visibility rules, upload validation and metadata stripping, preview-migration guards, backup encryption, workflow pinning and permissions, the audit and secret-scan policies. Never expose a secret, a DB URL or a contact message in logs, artifacts, PRs or docs.

## Review log

- 2026-12-26: first version, written from the code at 7264f1c.
