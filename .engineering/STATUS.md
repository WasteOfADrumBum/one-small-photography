<!-- generated from .engineering/state.json (revision 17); edit state.json through a checkpoint, not this file -->

# one-small-photography: development status

All values are **agent-reported**, not independently verified. Check GitHub before relying on them.

- Milestone: Photography 1.0 released and owner-approved; maintenance
- Active task: none recorded
- Branch: `claude/prevention`
- Recorded commit: `e44eb68` on `claude/prevention`
- Last checkpoint: 2026-12-30T18:14:28Z by Claude Code (Claude Duet)

## Next action

Look into issue #66 (weekly Firefox/WebKit failure) and fix or document it. Owner items below stay with Joshua Small.

## Completed

- Dec 2026 audit PRs merged: #68 CSP, #69 scrypt cost, #70 semver advisory, #72 per-IP caps, #73 CDN purge (dormant), #74 backups (dormant), #75 SECURITY.md
- PR #80 (2026-12-23): patched domutils and postcss-selector-parser advisories
- PR #81 (2026-12-26): product, design and threat model docs plus a verify skill
- PR #82 (2026-12-28): minor and patch dependency group
- PR #85 (2026-12-28): AI provenance adopted: agents sign commits (AI-Agent trailers), fill the PR Provenance section and append .engineering/PROVENANCE.md; advisory Provenance check added
- PR #86 (2026-12-30): tar override 8.2.3 (GHSA-4fq2-59rh-c7cw) and svgo css-what 8 override; the three css-what audit exceptions removed
- PR #88 (2026-12-30): Dependabot auto-merge for non-major updates once required checks pass;CodeQL scanning (JavaScript/TypeScript and workflows) (One Small Engineering docs/pr-watch.md)

## In progress

- Issue #66: weekly Firefox/WebKit browser tests failed; open

## Tests (agent-reported)

- `npm run audit:policy && npm test && npm run build`: pass, 2026-12-30T02:09:10Z

## Unverified changes

- Dependency graph is off, so GitHub dependency review is not in CI
- No VoiceOver or NVDA pass has been done; owner-reported Narrator, keyboard and phone checks from 2026-11-03 stand as owner-reported
- The deployment-failed alert job has not run on a real failed deployment
- Whether GitHub alert emails reach Joshua depends on his notification settings, not checked
- Carried over: file recovery only tested; restoring the real backup into a new database not tested
- Album tags (PR #46): the portfolio filter was viewed by the agent only on a temporary local page with fake albums at one desktop width; the admin tag picker was not viewed in a browser at all; no browser test covers either (the e2e seed has no tagged album, so the filter is hidden in the a11y sweep)
- Album tags (PR #46): no owner review before merge; the owner asked for the merge in the session (2026-11-13) and the previous main is on backup/main-2026-11-13-pre-pr46
- On production no album is tagged yet, so the filter has not been seen working on the live site
