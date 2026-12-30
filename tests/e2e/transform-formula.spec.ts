// juel-transform-editor's row for a value a slider can't show: the formula as it is, or the page's own words for it
// (`formulaText`): the Jollify app's Style panel showed `calc(-30cqw + var(--progress) * 60cqw)` to people who had
// chosen "Move across".
import { expect, test } from '@playwright/test';

test('a formula is shown as it is, or in the page\'s words, and can be cleared either way', async ({ page }) => {
    await page.goto('examples/Menus/Menu/context-menu.html');
    await page.waitForFunction(() => (window as any).exampleReady);
    await page.evaluate(() => {
        const editor = document.createElement('juel-transform-editor') as any;
        editor.declarations = { translate: '0 calc(var(--progress) * 60cqw)', rotate: 'calc(var(--odd) * 5deg)' };
        editor.formulaText = (formula: string) => formula.includes('--progress') ? 'Follows the progress' : null;
        document.body.append(editor);
    });
    const rows = page.locator('juel-transform-editor .formula');
    await expect(rows).toHaveText(['Follows the progress', 'calc(var(--odd) * 5deg)']);
    await page.locator('juel-transform-editor .row', { hasText: 'Follows the progress' }).locator('.clear').click();
    // The page is told; nothing else of the element's changes.
    await page.evaluate(() => { (document.querySelector('juel-transform-editor') as any).formulaText = undefined; });
    await expect(rows).toHaveText(['0 calc(var(--progress) * 60cqw)', 'calc(var(--odd) * 5deg)']);
});
