# cammorgan.com

## Overview

This is the personal website of Cam Morgan. Built using [Astro](https://astro.build/)

## Toolchain

Tool versions are pinned in three places so local dev and Render stay aligned:

| Tool | Local (`mise.toml`) | Deploy (`.node-version` / `NODE_VERSION`) | Ecosystem (`package.json`) |
|------|---------------------|---------------------------------------------|----------------------------|
| Node | 22.18.0 | 22.18.0 | `>=22.12.0 <23.0.0` |
| pnpm | 12.0.0 | (from `pnpm-lock.yaml`) | (from `mise.toml` / CI) |

This repo uses [mise](https://mise.en.dev/) for local Node and pnpm:

```bash
mise install
pnpm install --frozen-lockfile
```

`mise` manages which binaries you use in this directory. `package.json` and `.node-version` are the ecosystem-facing sources of truth for Node compatibility and deployment. pnpm is pinned in `mise.toml` (and used by CI via `mise-action`); the lockfile stays a single YAML document so GitHub Dependabot can update it.

## Deploy (Render)

The site deploys to [Render](https://render.com/) as a static site at [cammorgan.onrender.com](https://cammorgan.onrender.com). Service settings are codified in [`render.yaml`](render.yaml) at the repo root (build command, publish path, env vars). Pushes to `master` trigger builds automatically.

`SKIP_INSTALL_DEPS` avoids Render's automatic pnpm install (which passes flags incompatible with pnpm 12). Dependencies install only via the build command.

## Styling & UI stack

The site uses **Astro + React** with **restructured SCSS**:

- **Global SCSS** (`src/styles/global.scss`) — reset, design tokens, mixins, and base `body` / `a` styles. Import this from layouts only.
- **CSS Modules** (`*.module.scss`) — component styles for React. Astro scoped `<style>` does not pierce React islands, so islands should import a module.
- **React** — UI lives in `src/components/`. Omit `client:*` for static HTML; add a directive only when a component needs hydration.

Figtree 700 (body) and 800 (h1) are self-hosted via `@fontsource/figtree`. Additional weights need a matching Fontsource import before using `@include font(...)`.

## Dependency updates (Dependabot)

[Dependabot](https://docs.github.com/en/code-security/dependabot) opens weekly PRs on GitHub (`.github/dependabot.yml`). Related packages are grouped so Astro stays in sync.

Pull requests run the CI workflow (`.github/workflows/ci.yml`) before merge. After merging a **pnpm** bump, sync the version in `mise.toml`. After a **Node** bump in `.node-version`, update Render `NODE_VERSION` to match.

## Package security (pnpm)

Install scripts for native tooling (`esbuild`, `sharp`, `@parcel/watcher`) are blocked in `pnpm-workspace.yaml` (`allowBuilds: false`). Astro/Vite use prebuilt platform packages from the lockfile instead. Do not weaken that file with `minimumReleaseAge: 0`, `dangerouslyAllowAllBuilds`, or flipping those `allowBuilds` entries to `true` without reviewing the dependency.

## Commands

All commands are run from the root of the project:

* Install dependencies: `pnpm install`
* Dev server: `pnpm dev`
* Production build: `pnpm build`
* Preview build: `pnpm preview`
* Type check: `pnpm check`
