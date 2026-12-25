# CRT Portfolio

React, TypeScript, Vite, Tailwind, Framer Motion and Three.js site. `workers/` is the one backend: a Cloudflare Worker for the project form.

- **A merge to `main` publishes the live site** (`.github/workflows/deploy.yml`, GitHub Pages).
- Before a PR, run `bun run lint`, `bun run test` and `bun run build` (the build type-checks). Keep PRs to about 50 to 150 lines.
- The base path is `/crt-portfolio/`, in development too: `bun run dev --host 0.0.0.0 --port 5173`, then open `http://localhost:5173/crt-portfolio/`. Build asset URLs from `import.meta.env.BASE_URL`.
- Relative imports, function declarations for components, inline `type` imports, string unions instead of enums. No Prettier: match the file.
- React state and refs only. No state library, no clsx.
- [PRODUCT.md](./PRODUCT.md) says who the site is for, [PRD.md](./PRD.md) what it does and how it is built. [LEARNING.md](./LEARNING.md) says how he likes changes explained in a PR.
- This is ship-and-stop work: finish the requested queue and propose no ongoing polish. The site grows when there is a new project to show.
