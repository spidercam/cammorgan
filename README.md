# cammorgan.com

## Overview

This is the personal website of Cam Morgan. Built using [Astro](https://astro.build/)

## Toolchain

This repo uses [mise](https://mise.en.dev/) to pin local tool versions in `mise.toml`:

* **Node** 22.12 (requires **22.12+** per `engines` in `package.json`)
* **pnpm** 12.0.0 (also pinned via `packageManager` in `package.json`)

```bash
mise install
pnpm install --frozen-lockfile
```

`mise` manages which Node/pnpm binaries you use in this directory. `package.json` remains the ecosystem-facing source of truth for Node and package-manager compatibility.

## Package security (pnpm)

Install scripts for native tooling (`esbuild`, `sharp`, `@parcel/watcher`) are blocked in `pnpm-workspace.yaml` (`allowBuilds: false`). Astro/Vite use prebuilt platform packages from the lockfile instead. Do not weaken that file with `minimumReleaseAge: 0`, `dangerouslyAllowAllBuilds`, or flipping those `allowBuilds` entries to `true` without reviewing the dependency.

## Commands

All commands are run from the root of the project:

* Install dependencies: `pnpm install`
* Dev server: `pnpm dev`
* Production build: `pnpm build`
* Preview build: `pnpm preview`
