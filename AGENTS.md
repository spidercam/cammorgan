# AGENTS.md

Personal site for Cam Morgan: a single-page Astro 7 static site styled with SCSS. Keep changes small. Do not add a UI framework, CSS framework, or extra pages unless the user asks.

## Setup

Tool versions are pinned in `mise.toml` (Node 22.18.0, pnpm 12.0.0). Use those binaries, not a global or nvm Node.

```bash
# from the repo root
mise install
pnpm install --frozen-lockfile
```

- Always use **pnpm**. Never use npm, yarn, or bun.
- Always install with `--frozen-lockfile`. Do not rewrite `pnpm-lock.yaml` unless you are intentionally changing dependencies.
- `package.json` `packageManager` is `pnpm@12.0.0`. `engines.node` is `>=22.12.0 <23.0.0`.
- CI uses `jdx/mise-action`, then the same install/build/check commands below.

## Commands

```bash
pnpm dev       # Astro dev server
pnpm build     # production build → dist/
pnpm preview   # preview the production build
pnpm check     # astro check (TypeScript / template diagnostics)
```

There is no unit test suite. Treat `pnpm check` and `pnpm build` as the required checks.

## Git: commit only to master

**Do not create branches. Do not open pull requests.**

- Work on `master` only.
- `git pull origin master` (or rebase onto latest `master`) before you commit.
- Commit and push directly to `origin/master`.
- Do not run `git checkout -b`, `git switch -c`, or any other branch-creation command.
- Do not use GitHub to open, update, or merge a PR for agent work.
- Dependabot may still open its own PRs. Leave those alone unless the user asks you to review or merge one.

This repo is a personal site. Feature branches and agent PRs add noise. Pushes to `master` already trigger GitHub Actions and the Render deploy.

## Project layout

| Path | Role |
|------|------|
| `src/pages/index.astro` | Homepage markup and links |
| `src/layouts/BaseLayout.astro` | Document shell, meta, fonts, canonical URL |
| `src/styles/main.scss` | All styles (`@layer reset, tokens, base, layout`) |
| `public/` | Static files copied as-is (favicons, PDFs) |
| `astro.config.mjs` | Astro config (`site` is `https://www.cammorgan.com`) |
| `render.yaml` | Render static-site blueprint |
| `mise.toml` / `.node-version` | Pinned toolchain |

## Conventions

- **Astro + HTML + SCSS only.** React, Tailwind, CSS Modules, and similar were removed on purpose. Do not re-add them unless the user explicitly asks.
- Put new styles in `src/styles/main.scss` using the existing layers. Do not introduce a second styling system.
- Keep the homepage a simple landing page (name + nav links). Do not invent extra sections, analytics, or content.
- Preserve `public/assets/pdfs/Cameron-Morgan_Portfolio.pdf` and `public/assets/pdfs/Cameron-Morgan_Resume.pdf`. CI fails if they are missing from `dist/`.
- Do not commit secrets, `.env*`, `node_modules`, `dist`, or `.cursor`.
- Prefer editing existing files over adding new ones.

## Version pins (keep in sync)

If you bump a tool, update every place it is pinned:

| Tool | Files |
|------|--------|
| Node | `mise.toml`, `.node-version`, `package.json` `engines`, `render.yaml` `NODE_VERSION` |
| pnpm | `mise.toml`, `package.json` `packageManager` |

After a Dependabot **pnpm** bump, sync `mise.toml`. After a **Node** bump in `.node-version`, sync Render `NODE_VERSION`.

`render.yaml` sets `SKIP_INSTALL_DEPS=true` because Render’s automatic pnpm install is incompatible with pnpm 12. Do not remove that flag. Dependencies install only via `pnpm install --frozen-lockfile && pnpm build`.

## Security

Do not weaken `pnpm-workspace.yaml`:

- no `minimumReleaseAge: 0`
- no `dangerouslyAllowAllBuilds`
- do not flip `allowBuilds` for `@parcel/watcher`, `esbuild`, or `sharp` to `true` without reviewing the package

Astro/Vite use prebuilt platform packages from the lockfile.

## Verify before you finish

1. `pnpm check`
2. `pnpm build`
3. Confirm `dist/assets/pdfs/Cameron-Morgan_Portfolio.pdf` and `dist/assets/pdfs/Cameron-Morgan_Resume.pdf` exist.
4. For UI, layout, or styling changes, exercise the homepage in a browser (desktop and a narrow viewport). A screenshot alone is not enough.

Do not deploy, change Render settings, or publish from the agent. A push to `master` deploys the static site automatically.
