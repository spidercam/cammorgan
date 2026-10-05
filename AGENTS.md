# AGENTS.md

Personal site for Cam Morgan: a single-page Astro 7 static site styled with CSS, plus a 404 page. Keep changes small. Do not add a UI framework, CSS framework, or extra pages unless the user asks. The 404 page (`src/pages/404.astro`) is approved and is not an "extra page".

## Setup

Tool versions are pinned in `mise.toml` (Node 22.18.0, pnpm 12.3.4). Use those binaries, not a global or nvm Node.

```bash
# from the repo root
mise install
pnpm install --frozen-lockfile
```

- Always use **pnpm**. Never use npm, yarn, or bun.
- Always install with `--frozen-lockfile`. Do not rewrite `pnpm-lock.yaml` unless you are intentionally changing dependencies.
- `package.json` `packageManager` is `pnpm@12.3.4`. `engines.node` is `>=22.12.0 <23.0.0`.
- CI uses `jdx/mise-action`, then the same install/check/build/lint commands below, plus a `lychee` link check. Actions are pinned to commit SHAs; keep the `# vX.Y.Z` comment when bumping.

## Commands

```bash
pnpm dev          # Astro dev server
pnpm build        # production build → dist/
pnpm preview      # preview the production build
pnpm check        # astro check (TypeScript / template diagnostics)
pnpm lint         # html-validate on dist/ (run after build)
pnpm verify:dist  # required files exist in dist/
pnpm verify       # check + build + lint + verify:dist
```

There is no unit test suite. Treat `pnpm verify` as the required check.

## Git: commit only to master

**Do not create branches. Do not open pull requests.**

- Work on `master` only.
- `git pull origin master` (or rebase onto latest `master`) before you commit.
- Commit and push directly to `origin/master`.
- Do not run `git checkout -b`, `git switch -c`, or any other branch-creation command.
- Do not use GitHub to open, update, or merge a PR for agent work.
- Dependabot may still open its own PRs. Leave those alone unless the user asks you to review or merge one.

This repo is a personal site. Feature branches and agent PRs add noise. Pushes to `master` already trigger GitHub Actions and the Render deploy. Workers Builds is not connected yet, so a push does not deploy the Worker.

## Project layout

| Path | Role |
|------|------|
| `src/pages/index.astro` | Homepage markup, links, JSON-LD, and scoped page styles |
| `src/pages/404.astro` | Not-found page (Render serves `dist/404.html` automatically) |
| `src/layouts/BaseLayout.astro` | Document shell, meta/Open Graph tags, font, canonical URL |
| `src/styles/main.css` | Global styles (`@layer reset, tokens, base, utilities`) |
| `public/` | Static files copied as-is (favicons, OG image, PDFs, `robots.txt`, `sitemap.xml`) |
| `astro.config.mjs` | Astro config: `site`, self-hosted Montserrat (`fonts`), hash-based CSP meta (`security.csp`) |
| `wrangler.jsonc` | Workers static-assets config (`dist/`, `404-page`, custom domains) |
| `public/_headers` | Security and cache headers for the Worker (copied into `dist/`) |
| `render.yaml` | Render blueprint, still the live `www` origin until the Worker serves the domain |
| `mise.toml` / `.node-version` | Pinned toolchain |

## Working

When a step doesn't need my input, keep going. Put status notes in the same message as your next action.

Stop and ask only when you can't continue without me, or before anything destructive: deleting data, force-pushing, or changing anything outside this repository.

## Conventions

- **Astro + HTML + CSS only.** React, Tailwind, CSS Modules, SCSS, and similar were removed on purpose. Do not re-add them unless the user explicitly asks.
- Put global styles in `src/styles/main.css` using the existing layers. Page-specific styles go in a scoped `<style>` block in that page. Do not introduce a second styling system.
- Keep the homepage a simple landing page (name + nav links). Do not invent extra sections, analytics, or content.
- Load nothing from third-party origins. Fonts come from the Astro `fonts` config; the CSP (`astro.config.mjs` meta, `public/_headers`, and `render.yaml` until cutover) must stay strict, with no `'unsafe-inline'`.
- If you add a public page, add it to `public/sitemap.xml`. If a PDF changes size noticeably, update its hint text in `src/pages/index.astro`.
- Preserve `public/assets/pdfs/Cameron-Morgan_Portfolio.pdf` and `public/assets/pdfs/Cameron-Morgan_Resume.pdf`. CI fails if they are missing from `dist/`.
- Do not commit secrets, `.env*`, `node_modules`, `dist`, or `.cursor`.
- Prefer editing existing files over adding new ones.

## Version pins (keep in sync)

If you bump a tool, update every place it is pinned:

| Tool | Files |
|------|--------|
| Node | `mise.toml`, `.node-version`, `package.json` `engines`, `render.yaml` `NODE_VERSION` |
| pnpm | `mise.toml`, `package.json` `packageManager` |

After a Dependabot **pnpm** bump, sync `mise.toml`. After a **Node** bump in `.node-version`, sync Render `NODE_VERSION` until that service is removed. Workers Builds uses `.node-version` and needs build variable `PNPM_VERSION` kept at the pinned pnpm.

`render.yaml` sets `SKIP_INSTALL_DEPS=true` because Render’s automatic pnpm install is incompatible with pnpm 12. Do not remove that flag. Dependencies install only via `pnpm install --frozen-lockfile && pnpm build`. Leave `render.yaml` in place until `www.cammorgan.com` is served by the Worker, then Cameron deletes the Render static site named `cammorgan`.

## Security

Do not weaken `pnpm-workspace.yaml`:

- no `minimumReleaseAge: 0`
- no `minimumReleaseAgeExclude` (the cooldown applies to astro too)
- no `dangerouslyAllowAllBuilds`
- do not flip `allowBuilds` for `@parcel/watcher`, `esbuild`, or `sharp` to `true` without reviewing the package

Astro/Vite use prebuilt platform packages from the lockfile.

## Verify before you finish

1. `pnpm verify` (type check, build, HTML lint, and required files in `dist/`, including both PDFs, `404.html`, `robots.txt`, and `sitemap.xml`)
2. For UI, layout, or styling changes, exercise the homepage in a browser (desktop and a narrow viewport). A screenshot alone is not enough.

Do not change Render dashboard settings. A push to `master` still deploys the Render static site. The domain has not moved: `www` is Render behind Cloudflare, and the apex 301s to `www`.
