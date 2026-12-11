import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.PLAYWRIGHT_BASE_URL;

if (!baseURL) {
    throw new Error('No store to test: set PLAYWRIGHT_BASE_URL, e.g. http://localhost/');
}

export default defineConfig({
    testDir: '.',
    // A cold Magento page can take a while on a shared runner.
    timeout: 120_000,
    expect: { timeout: 20_000 },
    workers: 1,
    fullyParallel: false,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI
        ? [['github'], ['list'], ['html', { open: 'never' }]]
        : [['list'], ['html', { open: 'never' }]],
    use: {
        baseURL,
        navigationTimeout: 90_000,
        actionTimeout: 20_000,
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
        video: 'retain-on-failure',
    },
    projects: [
        {
            name: 'storefront',
            testMatch: /storefront[\\/].*\.spec\.ts$/,
            use: { ...devices['Desktop Chrome'] },
        },
    ],
});
