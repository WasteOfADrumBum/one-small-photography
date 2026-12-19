# Security policy

OneSmallPhoto is a personal, non-commercial photography portfolio run by one person. Reports of
security problems are welcome and taken seriously.

## Reporting a vulnerability

Please report privately through GitHub:
[Report a vulnerability](https://github.com/WasteOfADrumBum/one-small-photography/security/advisories/new).
Only the maintainer sees the report. Please don't open a public issue, pull request or discussion
for a security problem, and don't post details anywhere public until a fix is live.

A useful report says what is affected, how to reproduce it (steps, a request or a short proof of
concept) and what an attacker could do with it.

## What's in scope

- The live site, https://photo.onesmall.company: public pages, the photo addresses (`/img/...`),
  the contact form, the login and the private admin.
- The code in this repository, including its GitHub Actions workflows and scripts.

Out of scope:

- Denial of service, load or volume testing, spam, and automated scanning that sends a large
  number of requests. The site runs on free tiers.
- Social engineering, phishing, or physical attacks.
- Problems in Vercel, Neon, Backblaze, Resend or GitHub themselves; please report those to them.
- Reports from automated tools with no demonstrated impact, missing best-practice headers with no
  exploit, and clickjacking on pages with no state-changing action.
- Anything that needs access to the owner's accounts or devices.

When testing, use only your own data, don't access or change anyone else's data (including the
contact messages and the admin account), don't try to guess passwords, and stop and report as soon
as you've confirmed a problem.

## Supported versions

Only the current production deployment (the `main` branch, live at photo.onesmall.company) is
supported. There are no older releases to patch.

## What to expect

- An acknowledgement within about 7 days, on a best-effort basis (this is a one-person project).
- A fix as soon as practical for confirmed problems, with credit in the advisory if you'd like it.
- There is no bug bounty or paid reward.
