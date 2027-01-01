# [www.cammorgan.com](https://www.cammorgan.com/)

## Overview

Personal portfolio website of [Cameron Morgan](https://www.cammorgan.com/), built with [Astro](https://astro.build/) and featuring web projects including [Seisho Study](https://www.seishostudy.org/), [Philosoflow](https://www.philosoflow.org/), [Bible Marrow](https://www.biblemarrow.org/), [Theochron](https://www.theochron.com/), and [Comic Stories](https://www.comicstories.org/).

## Toolchain

Tool versions are pinned so local dev and Workers Builds (`.node-version`) stay aligned:

| Tool | Local (`mise.toml` / `mise.lock`) | Deploy (`.node-version`) | Ecosystem (`package.json`) |
|------|-----------------------------------|--------------------------|----------------------------|
| Node | 26, resolved in `mise.lock` | 26 | `>=22.23.4` |
| pnpm | 12 (major float), resolved in `mise.lock` | (`package.json` `packageManager`) | `pnpm@12.31.0` |

This repo uses [mise](https://mise.en.dev/) for local Node and pnpm:

```bash
mise install
pnpm install --frozen-lockfile
```

`mise` manages which binaries you use in this directory. `mise.toml` requests Node 26 and pnpm 12, with `lockfile = true`. `mise.lock` records the resolved versions plus per-platform URLs and checksums. CI installs them with `mise install --locked`. `.node-version` is the Node major for Workers Builds. The exact pnpm version for dependency installs is `package.json` `packageManager`; `mise.toml` keeps the major float. The pnpm lockfile stays a single YAML document so GitHub Dependabot can update it.

## Deploy

`https://www.cammorgan.com` is served by the `cammorgan` Worker. `https://cammorgan.com` returns `301` to `https://www.cammorgan.com/`. DNS already uses Cloudflare nameservers. The Render static site is no longer the origin; delete that `cammorgan` service in the Render dashboard if it is still there.

[`wrangler.jsonc`](wrangler.jsonc) is the Workers static-assets config: build output `dist/`, `not_found_handling` `404-page` (serves `dist/404.html` with status 404), and a route for `www.cammorgan.com/*`. That route uses the existing proxied DNS record. A custom domain is not used, because Cloudflare rejects it while `www.cammorgan.com` still has externally managed DNS records (error 100117). `https://cammorgan.com` keeps its 301 to `www`. Response headers live in [`public/_headers`](public/_headers) (HSTS without `includeSubDomains` or `preload`, CSP `frame-ancestors` / `base-uri` / `form-action`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `X-Content-Type-Options`, and cache rules for `/assets/*` and `/_astro/*`). Each page also gets a hash-based Content Security Policy `<meta>` tag from Astro (`security.csp` in `astro.config.mjs`). The Inter and Alegreya fonts are self-hosted at build time; the only third-party origin allowed by the CSP is Cloudflare Web Analytics (`static.cloudflareinsights.com` / `cloudflareinsights.com`).

Workers Builds (not Cloudflare Pages) should build with `pnpm install --frozen-lockfile && pnpm run build:ci` and deploy production (`master`) with `pnpm exec wrangler deploy`. Non-production branches run `npx wrangler preview`, so `wrangler.jsonc` keeps an empty `previews` block; the production route stays at the top level. Node comes from `.node-version` (`26`). pnpm comes from `package.json` `packageManager` (`pnpm@12.31.0`). If a `PNPM_VERSION` build variable is set, keep it at `12.31.0`. Also set `SKIP_DEPENDENCY_INSTALL=true`. Production branch is `master`. The Worker name must stay `cammorgan`. Pushes to `master` deploy the Worker through Workers Builds.

## Styling

Global styles live in `src/styles/main.css` (reset, tokens, body defaults, utilities). Page-specific styles are scoped in each page template (`src/pages/index.astro`, `src/pages/about.astro`, `src/pages/404.astro`) and `src/layouts/BaseLayout.astro`. Shared site metadata and project data live in `src/data/site.ts`, and client-side theme and cursor aura modules live in `src/scripts/`. The site is Astro, HTML, and CSS.

## Dependency updates (Dependabot)

[Dependabot](https://docs.github.com/en/code-security/dependabot) opens weekly PRs on GitHub (`.github/dependabot.yml`). Related packages are grouped so Astro stays in sync. Other npm minor and patch updates share one pull request; major updates stay separate. TypeScript major updates are ignored until `@astrojs/check` supports TypeScript 7. GitHub Actions are pinned to commit SHAs, which Dependabot keeps updated.

Pull requests run the CI workflow (`.github/workflows/ci.yml`) before merge: type check, build, HTML lint (`html-validate`), required-file/SEO/performance-budget checks (`scripts/verify-dist.mjs`), Playwright browser and axe accessibility tests (`pnpm test:e2e`), and a link check (`lychee`). The same build also runs on pushes to `master` and on `workflow_dispatch`. Every Monday at 04:00 UTC the workflow runs `scripts/check-domains.sh` only. Pushes to `master` and manual runs also run that probe after the build. On a push it waits for the `Workers Builds: cammorgan` check. Each request retries a transient network failure for under two minutes. If a newer commit is already on `master`, Workers Builds skips this commit and the script probes the live site instead of waiting out a check Cloudflare does not post. A failed build still fails the job. If this commit is still the tip and no check appears, the wait fails after 45 minutes. Schedule and manual runs probe immediately. `https://cammorgan.com/` and `http://www.cammorgan.com/` must `301` or `308` to `https://www.cammorgan.com/`, and `http://cammorgan.com/` must `301` or `308` to `https://cammorgan.com/` or `https://www.cammorgan.com/`. The apex and `www` must answer `200`, or a `301`/`308` that lands on `200`, with `nosniff`, `X-Frame-Options: DENY`, and HSTS. A Cloudflare challenge is accepted only when `/robots.txt` or `/favicon.svg` then returns `200` with those headers. `https://www.cammorgan.com/assets/pdfs/does-not-exist.pdf` must return `404` and the not-found page. Both PDFs must return `200` `application/pdf`. The apex and `www` certificates are read in that job; it fails when either has 21 days or fewer left, and it prints the days remaining in the log and the job summary. A handshake that fails is retried; a certificate inside that window is not.

Dependabot's npm ecosystem does not update `packageManager`. `.github/workflows/pnpm-bump.yml` opens a pull request every Monday at 09:00 America/Los_Angeles that bumps `package.json` `packageManager` and `mise.lock` to the newest pnpm 12.x published at least 24 hours ago. Keep `mise.toml` on the major float. Workers Builds reads `.node-version` directly. Dependabot waits 3 days before opening npm updates.

## Package security (pnpm)

Install scripts for native tooling (`esbuild`, `sharp`, `@parcel/watcher`, `workerd`) are blocked in `pnpm-workspace.yaml` (`allowBuilds: false`). Astro/Vite use prebuilt platform packages from the lockfile instead. `minimumReleaseAge` is explicitly `1440` minutes (24 hours) and is strict because it is set in config; that applies to every package, including Astro. Do not set `minimumReleaseAge: 0` or `dangerouslyAllowAllBuilds`, and do not leave a `minimumReleaseAgeExclude` entry in place (a temporary exclude is only for an emergency patch). Do not flip those `allowBuilds` entries to `true` without reviewing the dependency.

## Commands

All commands are run from the root of the project:

* Install dependencies: `pnpm install --frozen-lockfile`
* Dev server: `pnpm dev`
* Production build: `pnpm build`
* Preview build: `pnpm preview`
* Type check: `pnpm check`
* Lint the built HTML: `pnpm lint`
* Verify required files, SEO metadata, and performance budgets: `pnpm verify:dist`
* Browser and axe accessibility tests (run after build): `pnpm test:e2e`
* Type check, build, lint, and dist verification: `pnpm verify`

## Local verification

Verify the production build and run browser and accessibility tests with `mise run verify`. Install dependencies first with `pnpm install --frozen-lockfile`. Browser tests require Google Chrome.

### Performance and accessibility

Run `mise run test:site` after building to check the current export at 390 and 1440 pixels. Playwright checks rendering, keyboard focus on interactive pages, horizontal overflow, images and axe WCAG A/AA rules. Automated checks cover the configured routes only.

[Site budgets](.github/site-budget.json) limit the export size and each route's initial local assets. Sizes use KiB, with gzip estimates for text, combined JavaScript and CSS totals, and the largest individual image and font. The load timer measures local navigation through font and content readiness. CI also times the production build and saves measurements in the run summary. Review the failing route and asset changes before adjusting a limit.

## Experimental Blood tooling (`blood/`)

The production site stays Astro-only (HTML, CSS, and minimal JS) so Cloudflare Workers Builds, strict CSP, and CI remain unchanged. An optional [Blood](https://github.com/anomalyco/blood) workspace in `blood/` provides two local experiments:

* `blood/verify-dist/` — Blood port of `scripts/verify-dist.mjs` (required files, PDF/ICO signatures, `_headers`, PDF `sizeHint` checks, SEO/JSON-LD validation, and build budgets) with `MemFs`-backed tests.
* `blood/aura-wasm/` — Blood → WebAssembly (`wasm32-unknown-unknown --emit cdylib`) demo implementing the dual-layer spring physics from `src/scripts/cursor-aura.ts`, verified from Node via `blood/aura-wasm/demo.mjs`.

```bash
cd blood
blood check && blood test && blood lint
blood run verify_dist.main -- ..
blood build aura_wasm --target wasm32-unknown-unknown --emit cdylib -o aura-wasm/aura_wasm.wasm
node aura-wasm/demo.mjs
```
