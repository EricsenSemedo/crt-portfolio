# Checks, auto-merge and rollback

## Checks on every pull request

`.github/workflows/ci.yml` ("Check pull requests") runs four jobs. Each one is a status check.

| Check | Command |
|---|---|
| `build` | `bun run build` (tsc + vite) |
| `lint` | `bun run lint` |
| `test` | `bun run test` (Vitest) |
| `smoke` | `bun run build`, then `bun run test:e2e` (Playwright, headless Chromium) |

The smoke test serves `dist/` with `vite preview`, waits for the loader, opens Profile, Projects and
Contact, and fails on any console error or uncaught exception. It runs twice: once with WebGL as the
browser gives it, once with WebGL blocked, so the "3D view unavailable" fallback is covered too.

Run it locally: `bun run build && bunx playwright install chromium && bun run test:e2e`.

## What merges itself

`.github/workflows/auto-merge.yml` labels each pull request `auto-merge` or `needs-owner`. It turns on
squash auto-merge only for `auto-merge`, and only after `main` requires all four checks.

**Low-risk (auto-merge)**, when every changed file is one of:

- `src/data/**`
- Markdown (`*.md`), except `AGENTS.md` and `CLAUDE.md`
- Images, video and audio under `public/**` or `docs/**` (avif, gif, jpg, png, webp, mp4, webm, mp3, ogg, wav)
- Dependabot patch or minor bumps of packages at 1.0 or later, that touch only `package.json` and `bun.lock`

**Owner review (needs-owner)**: everything else, including `src/three/**`, shaders,
`src/components/ThreeCRTStage.*`, `.github/**`, `vite.config.*`, `package.json`, `bun.lock`,
`src/main.tsx`, `index.html`, any `.js`/`.html` file, SVG and 3D assets, major bumps, 0.x packages
(`three`, `@types/three`, `eslint-plugin-react-refresh`), GitHub Actions bumps, drafts and forks.

`src/data/*.ts` is code. The four checks are its guard.

## Safety

- The workflow uses `pull_request_target`, so it always runs the copy on `main`. A pull request cannot edit its own review.
- It never checks out or runs pull request code. It reads the file list from the GitHub API.
- A push that adds a risky file flips the label to `needs-owner` and turns auto-merge off.

## Rollback

1. **Normal path:** `git revert <sha>` on a branch, open a pull request, merge. The normal deploy ships it.
2. **Fast path:** Actions > Deploy to GitHub Pages > Run workflow, on `main`, with `ref` set to the
   last good commit (it must already be on `main`). Then still revert: the next merge redeploys `main`.

## Settings this needs

Nothing auto-merges until the owner sets these:

- Settings > General > Pull Requests: "Allow auto-merge" on; squash merging only; "Automatically delete head branches" on.
- Settings > Rules > Rulesets: a branch ruleset on `main` that requires a pull request and the status checks `build`, `lint`, `test`, `smoke`.
- Settings > Actions > General: workflow permissions can stay "Read repository contents" (the workflows ask for what they need).
- Optional secret `AUTO_MERGE_TOKEN` (fine-grained token, this repo, Contents and Pull requests read/write), in Actions and Dependabot secrets. Without it, an auto-merged pull request does not start the Pages deploy; run the deploy by hand.

## Previews (not set up)

`rossjrw/pr-preview-action` can publish each pull request to a preview URL. It needs the Pages source
set to "Deploy from a branch", so it is left out for now.
