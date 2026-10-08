# cammorgan.com

## Overview

This is the personal website of Cam Morgan. Built using [Astro](https://astro.build/)

## Toolchain

Tool versions are pinned so local dev, Workers Builds (`.node-version`), and Render (`NODE_VERSION`, until that service is removed) stay aligned:

| Tool | Local (`mise.toml`) | Deploy (`.node-version` / `NODE_VERSION`) | Ecosystem (`package.json`) |
|------|---------------------|---------------------------------------------|----------------------------|
| Node | 22.18.0 | 22.18.0 | `>=22.12.0 <23.0.0` |
| pnpm | 12.3.4 | (from `pnpm-lock.yaml`) | (from `mise.toml` / CI) |

This repo uses [mise](https://mise.en.dev/) for local Node and pnpm:

```bash
mise install
pnpm install --frozen-lockfile
```

`mise` manages which binaries you use in this directory. `package.json` and `.node-version` are the ecosystem-facing sources of truth for Node compatibility and deployment. pnpm is pinned in `mise.toml` (and used by CI via `mise-action`); the lockfile stays a single YAML document so GitHub Dependabot can update it.

## Deploy

`https://www.cammorgan.com` is served by the `cammorgan` Worker. `https://cammorgan.com` still returns `301` to `https://www.cammorgan.com/`. DNS already uses Cloudflare nameservers. The Render static site is no longer the origin for `www`; delete that `cammorgan` service in the Render dashboard. `render.yaml` stays in the repo until that service is gone.

[`wrangler.jsonc`](wrangler.jsonc) is the Workers static-assets config: build output `dist/`, `not_found_handling` `404-page` (serves `dist/404.html` with status 404), and a route for `www.cammorgan.com/*`. That route uses the existing proxied DNS record. A custom domain is not used, because Cloudflare rejects it while `cammorgan.com` still has externally managed DNS records (error 100117). `https://cammorgan.com` keeps its existing 301 to `www`. Response headers live in [`public/_headers`](public/_headers) (HSTS without `includeSubDomains` or `preload`, CSP `frame-ancestors` / `base-uri` / `form-action`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `X-Content-Type-Options`, and cache rules for `/assets/*` and `/_astro/*`). Each page also gets a hash-based Content Security Policy `<meta>` tag from Astro (`security.csp` in `astro.config.mjs`). The Montserrat font is self-hosted at build time, so the site loads nothing from third-party origins.

Workers Builds (not Cloudflare Pages) should build with `pnpm install --frozen-lockfile && pnpm build` and deploy production (`master`) with `pnpm exec wrangler deploy`. Non-production branches run `npx wrangler preview`, so `wrangler.jsonc` keeps an empty `previews` block; the production route stays at the top level. Set build variables `PNPM_VERSION=12.3.4` and `SKIP_DEPENDENCY_INSTALL=true`. Node comes from `.node-version` (`22.18.0`). Production branch is `master`. The Worker name must stay `cammorgan`.

[`render.yaml`](render.yaml) remains until the Render service is deleted. `SKIP_INSTALL_DEPS` avoids Render's automatic pnpm install if that service is still building. Pushes to `master` deploy the Worker through Workers Builds.

## Styling & UI stack

Global styles live in `src/styles/main.css` (reset, tokens, body defaults, utilities). Page-specific styles are scoped in each page template (`src/pages/index.astro`, `src/pages/404.astro`). React and Tailwind were removed until a UI framework/CSS approach is chosen. To re-add later:

- **React:** `pnpm add @astrojs/react react react-dom` and register the integration in `astro.config.mjs`
- **Tailwind:** `pnpm add tailwindcss @tailwindcss/vite`, wire the Vite plugin, and import Tailwind in a global CSS file

## Dependency updates (Dependabot)

[Dependabot](https://docs.github.com/en/code-security/dependabot) opens weekly PRs on GitHub (`.github/dependabot.yml`). Related packages are grouped so Astro stays in sync. TypeScript major updates are ignored until `@astrojs/check` supports TypeScript 7. GitHub Actions are pinned to commit SHAs, which Dependabot keeps updated.

Pull requests run the CI workflow (`.github/workflows/ci.yml`) before merge: type check, build, HTML lint (`html-validate`), required-file check, and a link check (`lychee`). After merging a **pnpm** bump, sync the version in `mise.toml`. After a **Node** bump in `.node-version`, update Render `NODE_VERSION` to match until that service is removed. Workers Builds reads `.node-version` directly.

## Package security (pnpm)

Install scripts for native tooling (`esbuild`, `sharp`, `@parcel/watcher`) are blocked in `pnpm-workspace.yaml` (`allowBuilds: false`). Astro/Vite use prebuilt platform packages from the lockfile instead. pnpm's default release-age cooldown (~24h) applies to every package, including Astro. Do not weaken that file with `minimumReleaseAge: 0`, `minimumReleaseAgeExclude`, `dangerouslyAllowAllBuilds`, or flipping those `allowBuilds` entries to `true` without reviewing the dependency.

## Commands

All commands are run from the root of the project:

* Install dependencies: `pnpm install --frozen-lockfile`
* Dev server: `pnpm dev`
* Production build: `pnpm build`
* Preview build: `pnpm preview`
* Type check: `pnpm check`
* Lint the built HTML: `pnpm lint`
* Everything CI runs (check, build, lint, required files): `pnpm verify`
