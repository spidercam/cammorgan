// @ts-check
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { BUILD_BUDGETS } from './budgets.mjs';

const SITE_URL = 'https://www.cammorgan.com';

/** @param {string} message */
function fail(message) {
	console.error(`ERROR: ${message}`);
	process.exitCode = 1;
}

/**
 * @param {string} dir
 * @returns {string[]}
 */
function walkFiles(dir) {
	/** @type {string[]} */
	const results = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const fullPath = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			results.push(...walkFiles(fullPath));
		} else if (entry.isFile()) {
			results.push(fullPath);
		}
	}
	return results;
}

for (const file of [
	'index.html',
	'about/index.html',
	'404.html',
	'robots.txt',
	'sitemap.xml',
	'og-image.png',
	'apple-touch-icon.png',
	'favicon.svg',
	'favicon.ico',
	'_headers',
	'assets/pdfs/Cameron-Morgan_Portfolio.pdf',
	'assets/pdfs/Cameron-Morgan_Resume.pdf',
]) {
	const filePath = `dist/${file}`;
	const stat = statSync(filePath, { throwIfNoEntry: false });
	if (!stat?.isFile() || !stat.size) {
		fail(`${filePath} is missing or empty`);
		continue;
	}

	if (file.endsWith('.pdf') || file === 'favicon.ico') {
		const signature = file.endsWith('.pdf') ? '%PDF-' : '\x00\x00\x01\x00';
		if (!readFileSync(filePath).subarray(0, signature.length).equals(Buffer.from(signature))) {
			fail(`${filePath} has an invalid file signature`);
		}
	}

	if (file === '_headers') checkHeaders(readFileSync(filePath, 'utf8'));
}

/** @param {string} contents */
function checkHeaders(contents) {
	/** @type {Set<string>} */
	const rules = new Set();
	/** @type {string | undefined} */
	let route;
	for (const line of contents.split('\n')) {
		const value = line.trim();
		if (!value || value.startsWith('#')) continue;
		if (/^\s/.test(line)) rules.add(`${route} ${value}`);
		else route = value;
	}

	for (const rule of [
		'/* X-Content-Type-Options: nosniff',
		'/* X-Frame-Options: DENY',
		'/* Strict-Transport-Security: max-age=31536000',
		"/* Content-Security-Policy: frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
		'/assets/* Cache-Control: public, max-age=86400',
		'/_astro/* Cache-Control: public, max-age=31536000, immutable',
	]) {
		if (!rules.has(rule)) fail(`dist/_headers missing rule for ${rule}`);
	}
}

/**
 * @param {string} html
 * @param {string} attr
 * @param {string} name
 * @returns {string | null}
 */
function extractMeta(html, attr, name) {
	const pattern = new RegExp(
		`<meta\\b(?=[^>]*\\b${attr}=["']${name}["'])(?=[^>]*\\bcontent=["']([^"']*)["'])[^>]*>`,
		'i',
	);
	return html.match(pattern)?.[1] ?? null;
}

function checkDocumentSizeHints() {
	const siteSource = readFileSync('src/data/site.ts', 'utf8');
	const docsBlock = siteSource.match(
		/export\s+const\s+documents\s*=\s*\{([\s\S]*?)\}\s*as\s+const;/,
	)?.[1];
	if (!docsBlock) {
		fail('Could not locate documents definition in src/data/site.ts');
		return;
	}

	const entries = [
		...docsBlock.matchAll(/href:\s*['"]([^'"]+\.pdf)['"][\s\S]*?sizeHint:\s*['"]([^'"]+)['"]/g),
	];
	if (entries.length === 0) {
		fail('No PDF sizeHint entries found in src/data/site.ts');
		return;
	}

	for (const [, href, sizeHint] of entries) {
		const filePath = path.join('dist', href.replace(/^\//, ''));
		const stat = statSync(filePath, { throwIfNoEntry: false });
		if (!stat?.isFile()) {
			fail(`${filePath} referenced in src/data/site.ts is missing from dist/`);
			continue;
		}

		const hintMatch = sizeHint.match(/^PDF,\s*(\d+(?:\.\d+)?)\s*(KB|MB)$/i);
		if (!hintMatch) {
			fail(`Unsupported sizeHint format "${sizeHint}" for ${href}`);
			continue;
		}

		const [, valueStr, unitRaw] = hintMatch;
		const unit = unitRaw.toUpperCase();
		const divisor = unit === 'MB' ? 1024 * 1024 : 1024;
		const decimals = valueStr.includes('.') ? valueStr.split('.')[1].length : 0;
		const expected = Number((stat.size / divisor).toFixed(decimals));
		const actualHint = Number(valueStr);

		if (expected !== actualHint) {
			fail(
				`${href} sizeHint is "${sizeHint}", but ${filePath} is ${stat.size} B (expected "PDF, ${expected} ${unit}")`,
			);
		}
	}
}

function checkSeo() {
	const sitemap = readFileSync('dist/sitemap.xml', 'utf8');
	const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
	if (sitemapUrls.length === 0) {
		fail('dist/sitemap.xml contains no <loc> entries');
	}

	const expectedPages = [
		{ file: 'dist/index.html', canonical: `${SITE_URL}/` },
		{ file: 'dist/about/index.html', canonical: `${SITE_URL}/about/` },
	];

	for (const url of sitemapUrls) {
		if (!url.startsWith(`${SITE_URL}/`)) {
			fail(`sitemap.xml contains unexpected origin: ${url}`);
			continue;
		}
		const pathname = new URL(url).pathname;
		const targetFile =
			pathname === '/' ? 'dist/index.html' : `dist${pathname.replace(/\/$/, '')}/index.html`;
		if (!statSync(targetFile, { throwIfNoEntry: false })?.isFile()) {
			fail(`sitemap.xml references ${url}, but ${targetFile} does not exist`);
		}
	}

	for (const { file, canonical } of expectedPages) {
		if (!sitemapUrls.includes(canonical)) {
			fail(`dist/sitemap.xml is missing ${canonical}`);
		}

		const html = readFileSync(file, 'utf8');
		const title = html.match(/<title>([^<]+)<\/title>/i)?.[1]?.trim() ?? '';
		if (title.length < 10 || title.length > 70) {
			fail(`${file} <title> length (${title.length}) should be between 10 and 70 chars`);
		}

		const description = extractMeta(html, 'name', 'description') ?? '';
		if (description.length < 50 || description.length > 170) {
			fail(
				`${file} meta description length (${description.length}) should be between 50 and 170 chars`,
			);
		}

		const canonicalHref = html.match(
			/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i,
		)?.[1];
		if (canonicalHref !== canonical) {
			fail(`${file} canonical URL is "${canonicalHref}", expected "${canonical}"`);
		}

		if (extractMeta(html, 'name', 'robots')?.includes('noindex')) {
			fail(`${file} should not contain noindex`);
		}

		for (const prop of ['og:title', 'og:description', 'og:url', 'og:image', 'og:type']) {
			if (!extractMeta(html, 'property', prop)) {
				fail(`${file} is missing meta property="${prop}"`);
			}
		}

		for (const name of ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image']) {
			if (!extractMeta(html, 'name', name)) {
				fail(`${file} is missing meta name="${name}"`);
			}
		}

		const h1Matches = html.match(/<h1\b/gi) ?? [];
		if (h1Matches.length !== 1) {
			fail(`${file} should have exactly 1 <h1>, found ${h1Matches.length}`);
		}

		const jsonLdMatches = [
			...html.matchAll(
				/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
			),
		];
		if (jsonLdMatches.length === 0) {
			fail(`${file} is missing JSON-LD structured data`);
		} else {
			for (const [, raw] of jsonLdMatches) {
				try {
					const parsed = JSON.parse(raw);
					if (parsed['@context'] !== 'https://schema.org' || !Array.isArray(parsed['@graph'])) {
						fail(`${file} JSON-LD must declare @context "https://schema.org" and @graph array`);
					}
				} catch (error) {
					fail(
						`${file} has invalid JSON-LD: ${error instanceof Error ? error.message : String(error)}`,
					);
				}
			}
		}

		const fontPreloads =
			html.match(/<link\b[^>]*rel=["']preload["'][^>]*as=["']font["'][^>]*>/gi) ?? [];
		if (fontPreloads.length > BUILD_BUDGETS.maxFontPreloads) {
			fail(
				`${file} preloads ${fontPreloads.length} fonts (budget: <= ${BUILD_BUDGETS.maxFontPreloads})`,
			);
		}
	}

	const notFoundHtml = readFileSync('dist/404.html', 'utf8');
	if (!extractMeta(notFoundHtml, 'name', 'robots')?.includes('noindex')) {
		fail('dist/404.html must include a noindex robots meta tag');
	}
	if (/<link\b[^>]*rel=["']canonical["']/i.test(notFoundHtml)) {
		fail('dist/404.html should not emit a canonical link');
	}
}

function checkBudgets() {
	const files = walkFiles('dist');
	let cssTotal = 0;
	let externalJsTotal = 0;
	// Count shared scripts once, just like shared external bundles.
	/** @type {Set<string>} */
	const inlineScripts = new Set();
	let fontsTotal = 0;
	let maxWebp = 0;
	let maxHtml = 0;

	for (const file of files) {
		const size = statSync(file).size;
		if (file.endsWith('.html')) {
			maxHtml = Math.max(maxHtml, size);
			const html = readFileSync(file, 'utf8');
			for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
				if (/\ssrc\s*=/i.test(attrs)) continue;
				const type = attrs.match(/\stype\s*=\s*["']?([^"'\s>]+)/i)?.[1] ?? '';
				if (/^(?:module|(?:text|application)\/(?:java|ecma)script)?$/i.test(type)) {
					inlineScripts.add(body);
				}
			}
			if (size > BUILD_BUDGETS.htmlMaxBytes) {
				fail(`${file} is ${size} B (budget: <= ${BUILD_BUDGETS.htmlMaxBytes} B)`);
			}
		} else if (file.startsWith('dist/_astro/') && file.endsWith('.css')) {
			cssTotal += size;
		} else if (file.startsWith('dist/_astro/') && file.endsWith('.js')) {
			externalJsTotal += size;
		} else if (file.startsWith('dist/_astro/fonts/') && file.endsWith('.woff2')) {
			fontsTotal += size;
			if (size > BUILD_BUDGETS.fontMaxBytes) {
				fail(`${file} is ${size} B (budget: <= ${BUILD_BUDGETS.fontMaxBytes} B)`);
			}
		} else if (file.startsWith('dist/_astro/') && file.endsWith('.webp')) {
			maxWebp = Math.max(maxWebp, size);
			if (size > BUILD_BUDGETS.webpMaxBytes) {
				fail(`${file} is ${size} B (budget: <= ${BUILD_BUDGETS.webpMaxBytes} B)`);
			}
		}
	}

	if (cssTotal > BUILD_BUDGETS.cssTotalMaxBytes) {
		fail(`Total CSS is ${cssTotal} B (budget: <= ${BUILD_BUDGETS.cssTotalMaxBytes} B)`);
	}
	let inlineJsTotal = 0;
	for (const script of inlineScripts) inlineJsTotal += Buffer.byteLength(script);
	const inlineJsKiB = inlineJsTotal / 1024;
	if (inlineJsKiB > BUILD_BUDGETS.inlineJsMaxKiB) {
		fail(
			`Inline JS is ${inlineJsKiB.toFixed(1)} KiB (budget: <= ${BUILD_BUDGETS.inlineJsMaxKiB} KiB)`,
		);
	}
	const jsTotal = externalJsTotal + inlineJsTotal;
	if (jsTotal > BUILD_BUDGETS.jsTotalMaxBytes) {
		fail(`Total JS is ${jsTotal} B (budget: <= ${BUILD_BUDGETS.jsTotalMaxBytes} B)`);
	}
	if (fontsTotal > BUILD_BUDGETS.fontsTotalMaxBytes) {
		fail(`Total fonts is ${fontsTotal} B (budget: <= ${BUILD_BUDGETS.fontsTotalMaxBytes} B)`);
	}

	const ogSize = statSync('dist/og-image.png', { throwIfNoEntry: false })?.size ?? 0;
	if (ogSize > BUILD_BUDGETS.ogImageMaxBytes) {
		fail(`dist/og-image.png is ${ogSize} B (budget: <= ${BUILD_BUDGETS.ogImageMaxBytes} B)`);
	}

	/** @param {number} bytes */
	const kib = (bytes) => `${(bytes / 1024).toFixed(1)} KiB`;
	console.log(
		`Build sizes — max HTML: ${kib(maxHtml)}, CSS: ${kib(cssTotal)}, JS: ${kib(jsTotal)} (inline: ${kib(inlineJsTotal)}, external: ${kib(externalJsTotal)}), fonts: ${kib(fontsTotal)}, max WebP: ${kib(maxWebp)}, OG: ${kib(ogSize)}`,
	);
}

checkDocumentSizeHints();
checkSeo();
checkBudgets();
