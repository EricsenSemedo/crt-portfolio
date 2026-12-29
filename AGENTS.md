# CRT Portfolio

React, TypeScript, Vite, Tailwind, Framer Motion and Three.js site. `workers/` is the one backend: a Cloudflare Worker for the project form.

- The base path is `/crt-portfolio/`, in development too: `bun run dev --host 0.0.0.0 --port 5173`, then open `http://localhost:5173/crt-portfolio/`. Build asset URLs from `import.meta.env.BASE_URL`.
- Relative imports, function declarations for components, inline `type` imports, string unions instead of enums. No Prettier: match the file.
- React state and refs only. No state library, no clsx.
- [PRODUCT.md](./PRODUCT.md) says who the site is for, [PRD.md](./PRD.md) what it does and how it is built. [LEARNING.md](./LEARNING.md) says how he likes changes explained in a PR.
- This is ship-and-stop work: finish the requested queue and propose no ongoing polish. The site grows when there is a new project to show.

## Workflow

- One request or problem gets its own branch from current `main` in its own worktree, and comes back as one squash-merged PR to `main`, about 50 to 150 lines, with a plain title that says what a visitor gets.
- Ready means that the pull request check passes on the latest commit (`bun run lint`, `bun run test` and `bun run build`, which type-checks; run them yourself first), and the PR shows before and after pictures at phone and computer size, or a short video for motion.
- **A merge to `main` publishes the live site** (`.github/workflows/deploy.yml`, GitHub Pages). Two kinds of PR (Ericsen, 2026-12-29):
  - **Merge without asking:** small fixes, cleanup, dead code, tests and docs, when the pull request check is green on the latest commit and you are 95% sure nothing breaks.
  - **Ask first:** anything that changes how the site looks, feels or reads, contact forms or details, and anything you are unsure about.
  - After either, check the change on the live page.
- Before you merge, catch the branch up with `main` and list anything the merge would remove. If it drops approved work, fix that first.
- Every ready PR that waits for his yes gets a card on his review page's Portfolio tab. One that merges by itself gets none. The card shows the before and after pictures and links the PR. Take it off once the PR is merged or closed.
- The merged PR is the record of what was done. Plans, notes and PR pictures stay out of `main`: pictures go on the `pr-assets` branch.
