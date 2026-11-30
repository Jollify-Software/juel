// juel-menu with a submenu in the middle (as the Jollify app's menu has "Export ▸"): the arrow keys skip the shut
// submenu's items, which can't take the focus, instead of stopping at the item holding them. An open submenu's
// items are walked like the others.
import { expect, test } from '@playwright/test';

test('the arrow keys skip a shut submenu\'s items, and walk an open one\'s', async ({ page }) => {
    await page.goto('examples/Menus/Menu/context-menu.html');
    await page.waitForFunction(() => (window as any).exampleReady);
    await page.evaluate(() => {
        const host = document.createElement('div');
        host.id = 'host';
        document.body.append(host);
        host.attachShadow({ mode: 'open' }).innerHTML = `
            <juel-menu trigger="click">
                <button slot="trigger">More</button>
                <juel-menu-item value="rename" label="Rename"></juel-menu-item>
                <juel-menu-item value="export" label="Export">
                    <juel-menu-item value="pdf" label="PDF"></juel-menu-item>
                    <juel-menu-item value="html" label="HTML"></juel-menu-item>
                </juel-menu-item>
                <juel-menu-item value="settings" label="Settings"></juel-menu-item>
            </juel-menu>`;
    });
    const focused = () => page.evaluate(() => document.getElementById('host')!.shadowRoot!.activeElement?.getAttribute('value'));
    await page.mouse.move(0, 0);
    await page.locator('#host button').focus();
    await page.keyboard.press('ArrowDown');
    await expect.poll(focused).toBe('rename');
    const walk: (string | null | undefined)[] = [];
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowUp']) {
        await page.keyboard.press(key);
        walk.push(await focused());
    }
    // Down: Export, Settings, round to Rename; up: round to Settings, Export.
    expect(walk).toEqual(['export', 'settings', 'rename', 'settings', 'export']);

    await page.evaluate(() => { (document.getElementById('host')!.shadowRoot!.querySelector('juel-menu-item[value="export"]') as any).open = true; });
    await page.keyboard.press('ArrowDown');
    expect(await focused()).toBe('pdf');
    await page.keyboard.press('ArrowDown');
    expect(await focused()).toBe('html');
});
