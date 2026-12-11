import { expect, test } from '@playwright/test';

// A 200 proves very little on its own: the admin login page, a CMS no-route
// page and a Magento error page all answer 200 with a header, a footer and a
// title.
test.describe('Storefront smoke test', () => {
    test('serves the homepage with its static content deployed', async ({ page }) => {
        const response = await page.goto('/');

        await test.step('the homepage responds 200', async () => {
            expect(response?.status(), 'the homepage should respond 200').toBe(200);
        });

        await test.step('the response is the storefront homepage, not some other 200', async () => {
            await expect(page.locator('body')).toHaveClass(/cms-index-index/);
        });

        await test.step('static content is deployed', async () => {
            await expect(page.locator('link[rel="stylesheet"]').first()).toBeAttached();

            // A stylesheet that 404s is still a link element, so ask the
            // browser whether any of them parsed into rules.
            const ruleCount = await page.evaluate(() =>
                Array.from(document.styleSheets).reduce((total, sheet) => {
                    try {
                        return total + sheet.cssRules.length;
                    } catch {
                        return total;
                    }
                }, 0),
            );
            expect(ruleCount, 'at least one stylesheet should have loaded').toBeGreaterThan(0);
        });
    });
});
