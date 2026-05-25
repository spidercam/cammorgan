# cammorgan.com

## Overview

This is the personal website of Cam Morgan. Built using [Astro](https://astro.build/)

## Toolchain

This repo pins **pnpm 11.2.2** via the `packageManager` field in `package.json`.
```

Node **22.12+** is required (`engines` in `package.json`).

## Package security (pnpm)

Install scripts for native tooling (`esbuild`, `sharp`, `@parcel/watcher`) are blocked in `pnpm-workspace.yaml` (`allowBuilds: false`). Astro/Vite use prebuilt platform packages from the lockfile instead. Do not weaken that file with `minimumReleaseAge: 0`, `dangerouslyAllowAllBuilds`, or flipping those `allowBuilds` entries to `true` without reviewing the dependency.

## Commands

All commands are run from the root of the project, from a terminal:

* To run this project: `pnpm install`
* To run dev and start server on localhost: `pnpm astro dev`
* To build production to dist: `pnpm astro build`
* To preview build locally before deploying: `pnpm astro preview`