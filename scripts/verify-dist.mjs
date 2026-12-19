import { readFileSync, statSync } from 'node:fs';

function fail(message) {
	console.error(message);
	process.exitCode = 1;
}

for (const file of [
	'index.html', 'about/index.html', '404.html', 'robots.txt', 'sitemap.xml', 'og-image.png',
	'apple-touch-icon.png', 'favicon.svg', 'favicon.ico', '_headers',
	'assets/pdfs/Cameron-Morgan_Portfolio.pdf',
	'assets/pdfs/Cameron-Morgan_Resume.pdf',
]) {
	const path = `dist/${file}`;
	const stat = statSync(path, { throwIfNoEntry: false });
	if (!stat?.isFile() || !stat.size) {
		fail(`${path} is missing or empty`);
		continue;
	}

	if (file.endsWith('.pdf') || file === 'favicon.ico') {
		const signature = file.endsWith('.pdf') ? '%PDF-' : '\x00\x00\x01\x00';
		if (!readFileSync(path).subarray(0, signature.length).equals(Buffer.from(signature))) {
			fail(`${path} has an invalid file signature`);
		}
	}

	if (file === '_headers') checkHeaders(readFileSync(path, 'utf8'));
}

function checkHeaders(contents) {
	const rules = new Set();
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
