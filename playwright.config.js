/* eslint-disable no-magic-numbers */
const { defineConfig, devices } = require('@playwright/test');

const defaultBaseUrl = 'http://127.0.0.1:3000';
const baseURL = process.env.SELFPLAY_URL || defaultBaseUrl;
const headless = process.env.SELFPLAY_HEADLESS === 'false' ? false : true;
const hasCustomSelfPlayUrl = Boolean(process.env.SELFPLAY_URL);
const video = process.env.SELFPLAY_RECORD_VIDEO === 'true' ? 'on' : 'off';

module.exports = defineConfig({
	testDir: './tests/e2e',
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 2 : 0,
	workers: process.env.CI ? 1 : undefined,
	reporter: 'html',
	use: {
		baseURL,
		headless,
		trace: 'on-first-retry',
		video,
	},
	projects: [
		{
			name: 'chromium',
			use: { ...devices['Desktop Chrome'] },
		},
	],
	webServer: hasCustomSelfPlayUrl
		? undefined
		: {
			command: 'npm start',
			url: defaultBaseUrl,
			reuseExistingServer: !process.env.CI,
			timeout: 120000,
		},
});
