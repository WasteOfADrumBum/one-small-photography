# Provenance ledger: One Small Photography

Who made each merged change, and why. Append-only: the agent that makes a pull request adds one line in the same PR, and nobody edits or removes earlier lines. On a merge conflict, keep every line from both sides, in date order. Reviews, approvals and merges are recorded in each PR's Provenance section.

Rules: `.ai/shared/provenance.md` (One Small AI Engineering Standards). Agent ids: `claude-duet`, `claude-code`, `chatgpt-codex`, `chatgpt`, `grok-bulma`, `copilot`, `gemini`, `joshua`.

One line per pull request, oldest first: `- <date, UTC> | <#PR or branch> | <agent>: <role> | <why>`.

- 2026-12-28 | #85 | claude-duet: made | adopt AI provenance (ai-standards 1.3.0): agent instructions, PR template, this ledger and an advisory check
- 2026-12-30 | #86 | claude-duet: made | patch tar (GHSA-4fq2-59rh-c7cw) and move svgo to css-what 8 so three audit exceptions can go before they expire on 2027-01-12
- 2026-12-30 | #88 | claude-duet: made | prevention: Dependabot auto-merge for non-major updates once required checks pass;CodeQL scanning (JavaScript/TypeScript and workflows)
