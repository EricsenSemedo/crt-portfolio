# PRD — CRT Portfolio

## Overview

Personal portfolio set in a 3D room at night with three CRT televisions: Profile, Projects and
Contact. Picking a set moves the camera to it and opens a full-screen page with CRT effects
(scanlines, noise, a power-on line). A fourth page, Websites, has no set in the room and is reached
by link. The site uses one authored dark palette with shared color and effect tokens.

## Problem

Generic portfolio sites fail to stand out or demonstrate frontend craft. A portfolio
should itself be a portfolio piece — showcasing animation, theming, accessibility, and
interaction design skills while presenting project work.

## Goals

- [x] 3D room with three television sets, a photograph of it while it loads, and a plain fallback without WebGL
- [x] Full-screen pages with a CRT power-on, channel flip and power-off
- [x] One dark CRT palette via CSS custom properties
- [x] Projects under a title that rolls from section to section, and one page per project
- [x] Websites page with a project form for small businesses
- [x] Responsive layout, keyboard navigation and ARIA dialog semantics
- [x] GitHub Pages deployment at `/crt-portfolio/`

## Non-Goals

- No server-side rendering or database. The one backend is the Worker for the project form
- No CMS or dynamic content management
- No user accounts
- No light/dark mode switch or saved theme preference
- No external analytics or tracking scripts
- No IE or legacy browser support

## Architecture

```
index.html
  └─ main.tsx
      └─ App (HashRouter)
          ├─ ThreeCRTStage ─→ src/three (the room, camera and TV screens)
          │   └─ CRTLoadingScreen (photograph of the room until it is ready)
          └─ TVZoomOverlay (when a page is open)
              ├─ Navbar
              └─ Page (Home | Portfolio | Contact | Websites)
                  └─ Portfolio ─→ ProjectSections (RollingTitle, ProjectScreen)
                               └→ ProjectDetailView (nested modal)
```

### Key Patterns

- **The URL decides (usePortfolioNavigation):** the hash route picks the page, and App moves through
  overview, focusing, open and exiting to show it. A shared link opens its page at once and the room
  loads behind it.

- **Projects is a ring (ProjectSections):** the section at the marker of the rolling title is the one on
  top, and the others follow in the order the title turns. At the top of the page a pick changes the
  channel in place; further down it scrolls. Left alone the title rolls once round, and the first touch,
  key or scroll stops it. The address follows the section (`#/portfolio/<section>`) by replacing the
  entry, so Back still leaves the page. `titleDrum.ts` holds the maths, `titleDrumMotion.ts` the
  dragging and the spring, and `titleDrumCanvas.ts` draws the drum as one canvas, only while something
  about it changes. With reduced motion the title is a plain row of buttons.

- **Light to load (ProjectScreen):** one clip plays at a time. The next section's poster is ready, and
  every other picture waits until it is near the screen.

- **Modal stack (useModalAccessibility):** Custom hook managing focus trap, Escape key,
  `inert`/`aria-hidden` on background, and an `activeModalStack` array for nested modals
  (TVZoomOverlay > ProjectDetailView).

- **CRT palette:** CSS custom properties with `rgb(var(--token))` pattern for
  alpha-composable colors. Tailwind v4 `@theme` directive maps tokens to utility classes.
  The root palette and browser color scheme are always dark; no theme state or storage is used.

- **CRT effects:** `global-crt-overlay` covers the whole site; CRTScanlines, TVStatic and ChannelFlip
  are used inside pages. In the room, one shader (`src/three/televisions/crtGlass.ts`) draws each
  set's picture, tube marks and reflection on the model's own glass.

- **Models:** `TELEVISION_MODELS` names each channel's set and `ROOM_MODELS` (`src/three/assets/roomModels.ts`) the rest. The scene finds parts by mesh name and uses a stand-in when a file is missing.

- **The ball:** `src/three/basketball` holds the physics, aim, hoop, net and return, with its own tests. The net is a small cord simulation that sleeps when still (`docs/room-references/net-physics.md`).

## Success Metrics

| Metric | Target | Current |
|--------|--------|---------|
| Lighthouse Performance | > 90 | TBD |
| Lighthouse Accessibility | > 90 | TBD |
| TypeScript strict mode | Zero errors | Achieved |
| Mobile performance | Smooth zoom on mid-range devices | Not measured since the 3D room |
| Test coverage | Key utilities + hooks | Utilities, hooks, components, and scene geometry |

## Learning

See `LEARNING.md` for the owner's current proficiency levels and how he likes changes explained.

## Revision History

| Date | Change |
|------|--------|
| 2026-04-04 | Initial PRD created |
| 2026-09-07 | Removed unused theme switching, persistence, and transitions; kept the dark CRT palette (PR #60) |
| 2026-12-25 | Corrected to match the 3D room, routes and Worker; removed the finished task list (it is in git) |
| 2026-12-26 | Projects became sections under a rolling title, replacing the shelves |
