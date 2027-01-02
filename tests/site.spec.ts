import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { PAGE_BUDGETS } from '../scripts/budgets.mjs';

const captureHome =
	(globalThis as { process?: { env?: { CAPTURE_HOME?: string } } }).process?.env?.CAPTURE_HOME ===
	'1';

async function checkPageBudget(page: Page, path: string) {
	await page.goto(path);
	await page.evaluate(async () => {
		await document.fonts.ready;
		await Promise.all(Array.from(document.images, (img) => img.decode()));
	});
	const { requests, bytes } = await page.evaluate(() => {
		const entries = [
			...performance.getEntriesByType('navigation'),
			...performance.getEntriesByType('resource'),
		].filter(
			(entry) => new URL(entry.name).origin === location.origin,
		) as PerformanceResourceTiming[];
		return {
			requests: entries.length,
			bytes: entries.reduce((sum, entry) => sum + entry.decodedBodySize, 0),
		};
	});
	expect(bytes, path).toBeGreaterThan(0);
	expect(bytes, path).toBeLessThanOrEqual(PAGE_BUDGETS.decodedBodyMaxBytes);
	expect(requests, path).toBeLessThanOrEqual(PAGE_BUDGETS.maxRequests);
}

for (const device of [
	{ width: 1440, height: 900, scale: 1 },
	{ width: 390, height: 844, scale: 3 },
]) {
	test.describe(`cold loads at ${device.width}px (${device.scale}x)`, () => {
		test.use({
			viewport: { width: device.width, height: device.height },
			deviceScaleFactor: device.scale,
		});

		for (const scheme of ['light', 'dark'] as const) {
			const opposite = scheme === 'light' ? 'dark' : 'light';
			for (const saved of [undefined, opposite]) {
				test(`stays within budget and applies the selected theme (system ${scheme}, saved ${saved ?? 'none'})`, async ({
					page,
				}) => {
					await page.emulateMedia({ colorScheme: scheme });
					if (saved) {
						await page.addInitScript((theme) => localStorage.setItem('theme', theme), saved);
					} else {
						for (const path of ['/about/', '/404.html']) await checkPageBudget(page, path);
					}

					await checkPageBudget(page, '/');
					await expect(page.locator('.project')).toHaveCount(5);
					await expect(page.locator('[data-theme-toggle]')).toHaveAccessibleName(
						`Switch to ${saved ? scheme : opposite} mode`,
					);

					await page.click('[data-theme-toggle]');
					const next = saved ? scheme : opposite;
					await expect(page.locator('html')).toHaveAttribute('data-theme', next);
					await expect(page.locator(`meta[data-theme-color="${next}"]`)).toHaveAttribute(
						'media',
						'all',
					);
					await expect(
						page.locator(`meta[data-theme-color="${next === 'dark' ? 'light' : 'dark'}"]`),
					).toHaveAttribute('media', 'not all');
				});
			}
		}
	});
}

test.describe('layout, images, and console health', () => {
	for (const viewport of [
		{ name: 'mobile-320', width: 320, height: 568 },
		{ name: 'mobile-390', width: 390, height: 844 },
		{ name: 'desktop-1440', width: 1440, height: 900 },
	]) {
		test(`renders homepage and about without overflow or errors at ${viewport.name}`, async ({
			page,
		}) => {
			await page.setViewportSize({ width: viewport.width, height: viewport.height });

			const errors: string[] = [];
			page.on('pageerror', (err) => errors.push(err.message));
			page.on('console', (msg) => {
				if (msg.type() === 'error') errors.push(msg.text());
			});

			for (const path of ['/', '/about/', '/404.html']) {
				await page.goto(path);
				await page.evaluate(() => document.fonts.ready);

				const overflow = await page.evaluate(
					() => document.documentElement.scrollWidth > window.innerWidth,
				);
				expect(overflow, `horizontal overflow on ${path}`).toBe(false);

				const brokenImages = await page.evaluate(() =>
					[...document.images]
						.filter((img) => !img.complete || img.naturalWidth === 0)
						.map((img) => img.currentSrc || img.src),
				);
				expect(brokenImages, `broken images on ${path}`).toEqual([]);

				if (path === '/' && captureHome) {
					await page.screenshot({
						path: `.cache/home-${viewport.name}.png`,
						fullPage: true,
						animations: 'disabled',
					});
				}
			}

			expect(errors).toEqual([]);
		});
	}
});

test.describe('theme persistence and navigation', () => {
	test('persists manual theme choice across pages and reloads', async ({ page }) => {
		await page.emulateMedia({ colorScheme: 'light' });
		await page.goto('/');

		await page.click('[data-theme-toggle]');
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

		await page.click('a[href="/about/"]');
		await expect(page).toHaveURL(/\/about\/$/);
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

		await page.reload();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
		await expect(page.locator('meta[data-theme-color="dark"]')).toHaveAttribute('media', 'all');
		await expect(page.locator('meta[data-theme-color="light"]')).toHaveAttribute(
			'media',
			'not all',
		);
	});

	test('syncs theme changes across open tabs via storage events', async ({ context }) => {
		const pageA = await context.newPage();
		const pageB = await context.newPage();
		await pageA.emulateMedia({ colorScheme: 'light' });
		await pageB.emulateMedia({ colorScheme: 'light' });

		await pageA.goto('/');
		await pageB.goto('/about/');

		await pageA.click('[data-theme-toggle]');
		await expect(pageA.locator('html')).toHaveAttribute('data-theme', 'dark');
		await expect(pageB.locator('html')).toHaveAttribute('data-theme', 'dark');
		await expect(pageB.locator('[data-theme-toggle]')).toHaveAccessibleName('Switch to light mode');
		await expect(pageB.locator('meta[data-theme-color="dark"]')).toHaveAttribute('media', 'all');

		await pageA.close();
		await pageB.close();
	});

	test('serves both PDF links', async ({ request }) => {
		for (const path of [
			'/assets/pdfs/Cameron-Morgan_Portfolio.pdf',
			'/assets/pdfs/Cameron-Morgan_Resume.pdf',
		]) {
			const res = await request.get(path);
			expect(res.status()).toBe(200);
			const body = await res.body();
			expect(body.subarray(0, 5).toString('utf8')).toBe('%PDF-');
		}
	});
});

test.describe('keyboard, motion, quotations, and no-JS fallback', () => {
	test('skip-to-content link moves focus to main content', async ({ page }) => {
		await page.goto('/');

		await page.keyboard.press('Tab');
		const skipLink = page.locator('.skip-link');
		await expect(skipLink).toBeFocused();

		await page.keyboard.press('Enter');
		await expect(page.locator('#main-content')).toBeFocused();
	});

	test('navigates quotations with previous and next arrows without auto-rotating', async ({
		page,
	}) => {
		await page.clock.install();
		await page.goto('/');

		const quotes = page.locator('.quote-section figure');
		const total = await quotes.count();
		const paddedTotal = String(total).padStart(2, '0');
		const firstQuote = quotes.nth(0);
		const secondQuote = quotes.nth(1);
		const lastQuote = quotes.last();
		const prev = page.locator('[data-quote-prev]');
		const next = page.locator('[data-quote-next]');
		const counter = page.locator('[data-quote-counter]');
		const status = page.locator('[data-quote-status]');

		await expect(firstQuote).toHaveAttribute('aria-hidden', 'false');
		await expect(secondQuote).toHaveAttribute('aria-hidden', 'true');
		await expect(counter).toHaveText(`01 / ${paddedTotal}`);
		await expect(status).toHaveText('');

		// Does not advance on its own.
		await page.clock.fastForward(25_000);
		await expect(firstQuote).toHaveAttribute('aria-hidden', 'false');

		// Next advances to the second quote.
		await next.click();
		await expect(firstQuote).toHaveAttribute('aria-hidden', 'true');
		await expect(secondQuote).toHaveAttribute('aria-hidden', 'false');
		await expect(counter).toHaveText(`02 / ${paddedTotal}`);
		const secondQuoteText = (await secondQuote.locator('blockquote').textContent())?.trim() ?? '';
		await expect(status).toContainText(secondQuoteText);

		// Previous returns to the first quote, then wraps to the last quote.
		await prev.click();
		await expect(firstQuote).toHaveAttribute('aria-hidden', 'false');
		await expect(secondQuote).toHaveAttribute('aria-hidden', 'true');
		await expect(counter).toHaveText(`01 / ${paddedTotal}`);

		await prev.click();
		await expect(firstQuote).toHaveAttribute('aria-hidden', 'true');
		await expect(lastQuote).toHaveAttribute('aria-hidden', 'false');
		await expect(counter).toHaveText(`${paddedTotal} / ${paddedTotal}`);

		// Next wraps back to the first quote.
		await next.click();
		await expect(lastQuote).toHaveAttribute('aria-hidden', 'true');
		await expect(firstQuote).toHaveAttribute('aria-hidden', 'false');
		await expect(counter).toHaveText(`01 / ${paddedTotal}`);

		// Keyboard ArrowRight / ArrowLeft work when focus is inside the quote section.
		await next.focus();
		await page.keyboard.press('ArrowRight');
		await expect(secondQuote).toHaveAttribute('aria-hidden', 'false');
		await expect(counter).toHaveText(`02 / ${paddedTotal}`);

		await page.keyboard.press('ArrowLeft');
		await expect(firstQuote).toHaveAttribute('aria-hidden', 'false');
		await expect(counter).toHaveText(`01 / ${paddedTotal}`);

		// Touch swipe navigates and touchcancel resets tracking cleanly.
		await page.evaluate(() => {
			const section = document.querySelector('.quote-section');
			if (!section) throw new Error('missing quote section');
			const fireTouch = (type: string, x: number, y: number) => {
				const touch = new Touch({
					identifier: 1,
					target: section,
					clientX: x,
					clientY: y,
				});
				section.dispatchEvent(
					new TouchEvent(type, {
						bubbles: true,
						cancelable: true,
						touches: type === 'touchstart' ? [touch] : [],
						changedTouches: [touch],
					}),
				);
			};
			// Cancelled swipe should not trigger navigation on a subsequent touchend.
			fireTouch('touchstart', 240, 100);
			fireTouch('touchcancel', 200, 100);
			fireTouch('touchend', 100, 100);
		});
		await expect(firstQuote).toHaveAttribute('aria-hidden', 'false');

		await page.evaluate(() => {
			const section = document.querySelector('.quote-section');
			if (!section) throw new Error('missing quote section');
			const fireTouch = (type: string, x: number, y: number) => {
				const touch = new Touch({
					identifier: 2,
					target: section,
					clientX: x,
					clientY: y,
				});
				section.dispatchEvent(
					new TouchEvent(type, {
						bubbles: true,
						cancelable: true,
						touches: type === 'touchstart' ? [touch] : [],
						changedTouches: [touch],
					}),
				);
			};
			// Swipe left advances to next quote.
			fireTouch('touchstart', 240, 100);
			fireTouch('touchend', 140, 104);
		});
		await expect(secondQuote).toHaveAttribute('aria-hidden', 'false');
		await expect(counter).toHaveText(`02 / ${paddedTotal}`);
	});

	test('project rows respond to keyboard focus and hover', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'no-preference' });
		await page.goto('/');
		const first = page.locator('.project').first();
		await expect(page.locator('.project-title')).toHaveText([
			'Seisho Study',
			'Philosoflow',
			'Bible Marrow',
			'Theochron',
			'Comic Stories',
		]);
		await expect(page.locator('.project').last()).toHaveAttribute(
			'href',
			'https://www.comicstories.org/',
		);
		await page.locator('.bio-link').focus();
		await page.keyboard.press('Tab');
		await expect(first).toBeFocused();
		await expect(first.locator('.project-title')).not.toHaveCSS('transform', 'none');
		await page.keyboard.press('Tab');
		await expect(first.locator('.project-title')).toHaveCSS('transform', 'none');
		await first.hover();
		await expect(first.locator('.arrow')).not.toHaveCSS('transform', 'none');
	});

	test('respects reduced motion and keeps quotation arrows usable', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/');

		const first = page.locator('.project').first();
		await expect(first).toHaveCSS('animation-name', 'none');
		await first.hover();
		await expect(first.locator('.project-title')).toHaveCSS('transform', 'none');
		await expect(page.locator('[data-quote-prev]')).toBeVisible();
		await expect(page.locator('[data-quote-next]')).toBeVisible();

		await page.locator('[data-quote-next]').click();
		await expect(page.locator('.quote-section figure').nth(1)).toHaveAttribute(
			'aria-hidden',
			'false',
		);
	});

	test('degrades cleanly when JavaScript is disabled', async ({ browser }) => {
		const context = await browser.newContext({ javaScriptEnabled: false });
		const page = await context.newPage();
		await page.goto('/');

		await expect(page.locator('html')).toHaveClass(/no-js/);
		await expect(page.locator('.project[href]')).toHaveCount(5);
		await expect(page.locator('[data-theme-toggle]')).toBeHidden();
		await expect(page.locator('[data-quote-prev]')).toBeHidden();
		await expect(page.locator('[data-quote-next]')).toBeHidden();
		await expect(page.locator('[data-quote-counter]')).toBeHidden();
		await expect(page.locator('.quote-section figure').nth(0)).toHaveAttribute(
			'aria-hidden',
			'false',
		);

		const brokenImages = await page.evaluate(
			() => [...document.images].filter((img) => !img.complete || img.naturalWidth === 0).length,
		);
		expect(brokenImages).toBe(0);

		await context.close();
	});
});

test.describe('axe accessibility audit', () => {
	for (const scheme of ['light', 'dark'] as const) {
		for (const path of ['/', '/about/', '/404.html']) {
			test(`has zero WCAG A/AA violations on ${path} (${scheme})`, async ({ page }) => {
				await page.emulateMedia({ colorScheme: scheme });
				await page.goto(path);
				await page.evaluate(() => document.fonts.ready);

				const results = await new AxeBuilder({ page })
					.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
					.analyze();

				expect(results.violations).toEqual([]);
			});
		}
	}
});
