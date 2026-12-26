# Design principles: One Small Photography

How this product looks, reads and behaves. Agents read this before UI work.

## Principles

1. **Photos first, chrome second.** Dark backgrounds and muted accents so color in the photos carries the page. Rules out bright UI colors and busy backgrounds.
2. **Warm and personal, not corporate.** Polaroid frames, a handwritten accent font and first-person copy. Rules out stock-template layouts and sales language.
3. **Motion is a garnish.** GSAP and Lenis add scroll effects, never content; everything works and shows at once with motion off.
4. **One way to do each thing.** Reuse the existing components below before adding new ones; no second UI kit or icon set.

## Visual language

- **Source of truth:** the `@theme` block in `src/styles/global.css` (Tailwind CSS v4).
- **Color:** `espresso` #15120f (page), `moss` #1f241c (raised surfaces), `paper` #ede6da (body text), `sand` #b9a88f (quiet text, rules), `gold` #c6a15b (links, highlights), `sage` #7d8461 (buttons, tags), `polaroid` #f4efe6 (frames). Dark only (`color-scheme: dark`).
- **Type:** Fraunces Variable (headings, serif), Inter Variable (body), Caveat (handwritten notes), Cinzel Decorative (drop initials). Self-hosted through Fontsource.
- **Imagery:** three WebP or JPEG sizes per photo made in the browser (`src/components/admin/prepare-photo.ts`), served from `/img/<id>/<sm|md|lg>.<ext>` with copyright XMP embedded.
- **Motion:** `src/scripts/motion.ts` (GSAP ScrollTrigger, Flip, Lenis); returns early under `prefers-reduced-motion: reduce`.
- **Icons:** `lucide-react`.

## Components and patterns

| Need                    | Reuse                                                                                                                                                    |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page shell              | `src/layouts/BaseLayout.astro`, `src/layouts/AdminLayout.astro`                                                                                          |
| Navigation, footer      | `src/components/Nav.astro` (with `src/scripts/site-menu.ts` for the phone menu), `Footer.astro`                                                          |
| Photo grids and viewer  | `Gallery.astro`, `src/scripts/gallery-batches.ts`, `src/scripts/lightbox.ts`                                                                             |
| Album cards, filters    | `PolaroidStack.astro`, `AlbumFilter.astro` + `src/scripts/album-filter.ts`                                                                               |
| Sign-in and setup cards | `AuthCard.astro`                                                                                                                                         |
| Contact                 | `ContactForm.tsx` (honeypot field, errors in an alert region)                                                                                            |
| Not found               | `NotFound.astro`                                                                                                                                         |
| Admin controls          | `src/components/admin/ui.tsx`: `Button`, `TextField`, `TextArea`, `ErrorNote`, `Badge`, `VisibilityToggle`, `SaveToast` + `useSaveStatus`, `MoveButtons` |
| Admin reordering        | `sortable.tsx` (dnd-kit) with **Move earlier/later** buttons as the non-drag alternative                                                                 |
| Icon tooltips           | `src/scripts/icon-tip.ts` (shows on focus as well as hover)                                                                                              |

- Feedback: saves report through `SaveToast` in a status region; form errors are text linked to the field.
- Empty states: an empty album has its own tested page state (`e2e/a11y.spec.ts`).

## Content voice

- First person, plain and warm, as Joshua talking ("I'm not booking shoots these days, so this isn't a hire-me page").
- Say what happens with data in one plain sentence (the `/contact` privacy line).
- Avoid: prices, "book now", "packages", "clients", hype words. Alt text describes the photo itself, not "image of".

## Accessibility bar

- WCAG 2.2 AA minimum, including screen reader support. The repo does not set a stricter (AAA) bar; it does meet 2.4.11 focus-not-obscured (`scroll-padding-top` in `global.css`) and 24 px targets in the viewer.
- Automated, every PR (Chromium) and weekly (Firefox, WebKit via `.github/workflows/browsers.yml`): `e2e/a11y.spec.ts` runs axe-core with `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` on public and admin pages, plus landmark, accessible-name (Chromium accessibility tree), visible-focus, reduced-motion, 320 px reflow and 200% text tests. `e2e/lightbox.spec.ts` covers keyboard-only viewer use and focus return.
- Evidence and what still needs a person: `docs/ACCESSIBILITY-EVIDENCE.md`. A full screen reader and real-device pass is open (ROADMAP R-6).

## Non-goals

- Light theme, theme switcher, or a second color system.
- Autoplaying video, parallax that hides content, or motion that ignores the reduced-motion setting.
- Sales UI: pricing tables, booking widgets, calls to hire.
- A component library beyond `src/components/admin/ui.tsx` and the Astro components above.
