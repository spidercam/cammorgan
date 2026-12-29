// @ts-check

/**
 * Shared performance budgets for local build verification (`scripts/verify-dist.mjs`)
 * and Playwright cold-load tests (`tests/site.spec.ts`).
 *
 * Network-transfer budgets (gzipped per-route KiB and `exportKiB`) live in
 * `.github/site-budget.json` and are checked by `.github/scripts/site-check.mjs`.
 * Because `site-check.mjs` only measures external `script` requests (`jsKiB: 0`),
 * inline `<script>` size is explicitly tracked and budgeted below via `inlineJsMaxKiB`.
 */
export const BUILD_BUDGETS = {
	htmlMaxBytes: 32 * 1024,
	cssTotalMaxBytes: 16 * 1024,
	inlineJsMaxKiB: 6,
	jsTotalMaxBytes: 12 * 1024,
	fontMaxBytes: 55 * 1024,
	fontsTotalMaxBytes: 150 * 1024,
	webpMaxBytes: 45 * 1024,
	ogImageMaxBytes: 50 * 1024,
	maxFontPreloads: 2,
};

/**
 * Cold-load runtime budgets enforced in `tests/site.spec.ts` using uncompressed
 * `PerformanceResourceTiming.decodedBodySize` for same-origin requests.
 */
export const PAGE_BUDGETS = {
	decodedBodyMaxBytes: 400 * 1024,
	maxRequests: 20,
};
