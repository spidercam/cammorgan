import { defineConfig } from '@playwright/test';

export default defineConfig({
	testDir: './tests',
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [['github'], ['list']] : 'list',
	use: {
		baseURL: 'http://127.0.0.1:4322',
		channel: 'chrome',
		trace: 'on-first-retry',
	},
	webServer: {
		command: 'pnpm exec astro preview --host 127.0.0.1 --port 4322 --ignore-lock',
		url: 'http://127.0.0.1:4322/',
		reuseExistingServer: false,
		timeout: 30_000,
	},
});
