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
- **A merge to `main` publishes the live site** (`.github/workflows/deploy.yml`, GitHub Pages). Ask him before every merge. After it, check the change on the live page.
- Before you merge, catch the branch up with `main` and list anything the merge would remove. If it drops approved work, fix that first.
- Every PR that is ready gets a card on his review page's Portfolio tab, because each one waits for his yes. The card shows the before and after pictures and links the PR. Take it off once the PR is merged or closed.
- The merged PR is the record of what was done. Plans, notes and PR pictures stay out of `main`: pictures go on the `pr-assets` branch.
