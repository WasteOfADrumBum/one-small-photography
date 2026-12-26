---
name: verify
description: Verifies a change to One Small Photography (static checks, Vitest with a throwaway Postgres, Playwright and axe browser tests, build, manual keyboard and screen reader pass, Vercel preview and production smoke); use after any code, content or config change and before opening or merging a pull request.
---

# Verify a change to One Small Photography

Run the steps that apply to the change. Report each as passed, failed or not run (with the reason), quoting the command and its summary line. Never skip or weaken a check to get green. Details: `docs/TESTING.md`, `docs/CI-CD.md`.

1. **Install:** `npm ci` (Node 22.12 or newer, see `.nvmrc`).
2. **Static checks:** `npm run format:check`, `npm run lint`, `npm run check` (astro check), `npm run typecheck:ts7`. If workflows changed: `npm run workflows:lint` (actionlint and zizmor; downloads pinned binaries).
3. **Tests:** start a local Postgres 16 and set `TEST_DATABASE_URL` (local addresses only; the tests refuse anything else), then `npm test`. Without it the database tests skip: report that as partial. For migration changes also `npm run test:migrations`. Add or update a test for changed behavior. Shortcut for steps 2 and 3: `npm run verify`.
4. **Security checks** (if dependencies, auth, headers or workflows changed): `npm run audit:policy` and `npm run secrets:scan`.
5. **UI and accessibility:** set `E2E_DATABASE_URL`, then `npm run build:e2e` and `npm run test:e2e` (Chromium). Specs in `e2e/`: `a11y.spec.ts` (axe with WCAG 2.2 AA tags, focus, reflow, reduced motion), `lightbox.spec.ts`, `admin.spec.ts`, `contact.spec.ts`, `public.spec.ts`, `security.spec.ts`, `performance.spec.ts` (budgets in `e2e/budgets.json`). Other engines: `npm run test:e2e -- --project=firefox` or `--project=webkit`.
6. **Manual pass:** keyboard only through the changed flow (Tab order, visible focus, Escape closes the viewer and menu, focus returns), then a screen reader pass (NVDA, Narrator or VoiceOver) of the same flow. List either as not run if you could not do it; never claim it from axe alone.
7. **Build:** `npm run build`. Do not run `npm run vercel-build` locally against any real database: it applies migrations. CI runs it against an empty Postgres.
8. **Live deployment:** Vercel project for this repo. Each PR gets a Vercel preview (link in the PR checks/comment); previews get no database (`docs/DEPLOYMENT.md`), so data-driven pages there may be empty or error; judge layout, not data. The required check is "CI gate" in `.github/workflows/ci.yml`. After merge to `main`, Vercel deploys https://photo.onesmall.company; watch `.github/workflows/production-smoke.yml` (waits for `/version.json` to report the merged commit, then read-only checks). Locally: `node scripts/smoke.mjs`. A failure opens a `production-alert` issue.

## Report format

```
1. Install: passed (`npm ci`: "added N packages")
2. Static checks: passed (`npm run lint`: no problems)
3. Tests: passed (`npm test`: "Tests  N passed")
5. UI and accessibility: not run (no local Postgres for E2E_DATABASE_URL)
6. Manual pass: not run (no screen reader available)
8. Live deployment: passed (Production smoke run #N green for <sha>)
```
