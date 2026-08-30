# cammorgan.com

## Overview

This is the personal website of Cam Morgan. Built using [Astro](https://astro.build/)

## Toolchain

Tool versions are pinned in three places so local dev and Render stay aligned:

| Tool | Local (`mise.toml`) | Deploy (`.node-version` / `NODE_VERSION`) | Ecosystem (`package.json`) |
|------|---------------------|---------------------------------------------|----------------------------|
| Node | 22.18.0 | 22.18.0 | `>=22.12.0 <23.0.0` |
| pnpm | 12.0.0 | (from `pnpm-lock.yaml`) | `pnpm@12.0.0` |

This repo uses [mise](https://mise.en.dev/) for local Node and pnpm:

```bash
mise install
pnpm install --frozen-lockfile
```

`mise` manages which binaries you use in this directory. `package.json` and `.node-version` are the ecosystem-facing sources of truth for compatibility and deployment.

## Deploy (Render)

The site deploys to [Render](https://render.com/) as a static site at [cammorgan.onrender.com](https://cammorgan.onrender.com). Configuration lives in `render.yaml` — pushes to `master` trigger builds automatically.

| Setting | Value |
|---------|-------|
| Build | `pnpm install --frozen-lockfile && pnpm build` |
| Publish | `dist` |
| Node | `22.18.0` (via `.node-version` and `NODE_VERSION`) |
| Dashboard | [cammorgan on Render](https://dashboard.render.com/static/srv-d5emudchg0os73fljhdg) |

`SKIP_INSTALL_DEPS=true` avoids Render's automatic pnpm install (which passes flags incompatible with pnpm 12). Dependencies install only via the build command. No GitHub Actions required.

## Package security (pnpm)

Install scripts for native tooling (`esbuild`, `sharp`, `@parcel/watcher`) are blocked in `pnpm-workspace.yaml` (`allowBuilds: false`). Astro/Vite use prebuilt platform packages from the lockfile instead. Do not weaken that file with `minimumReleaseAge: 0`, `dangerouslyAllowAllBuilds`, or flipping those `allowBuilds` entries to `true` without reviewing the dependency.

## Commands

All commands are run from the root of the project:

* Install dependencies: `pnpm install`
* Dev server: `pnpm dev`
* Production build: `pnpm build`
* Preview build: `pnpm preview`
