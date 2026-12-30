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

// For a screen reader the submenu's lines weren't inside a menu (axe: aria-required-parent, critical), and nothing said
// that the item opens one.
test('to a screen reader, an item with a submenu opens a menu of its own', async ({ page }) => {
    await page.goto('examples/Menus/Menu/context-menu.html');
    await page.waitForFunction(() => (window as any).exampleReady);
    await page.evaluate(() => {
        const host = document.createElement('div');
        host.id = 'host';
        document.body.append(host);
        host.innerHTML = `
            <juel-menu trigger="click">
                <button slot="trigger">More</button>
                <juel-menu-item value="rename" label="Rename"></juel-menu-item>
                <juel-menu-item value="export" label="Export">
                    <juel-menu-item value="pdf" label="PDF"></juel-menu-item>
                </juel-menu-item>
                <juel-menu-item value="insert" label="Insert" aria-label="Insert something">
                    <juel-menu-item value="picture" label="Picture"></juel-menu-item>
                </juel-menu-item>
            </juel-menu>`;
    });
    await page.locator('#host button').click();
    const item = page.locator('#host juel-menu-item[value="export"]');
    await expect(item).toHaveAttribute('aria-haspopup', 'menu');
    await expect(item).toHaveAttribute('aria-expanded', 'false');
    await item.hover();
    await expect(item).toHaveAttribute('aria-expanded', 'true');
    // As Chrome tells it to a screen reader: PDF is in a menu called Export, and Export isn't called "Export PDF".
    await expect(page.getByRole('menuitem', { name: 'Export', exact: true })).toBeVisible();
    // (Its items are slotted into it, so Chrome's own tree is asked, not a locator inside a locator.)
    const { nodes } = await (await page.context().newCDPSession(page)).send('Accessibility.getFullAXTree');
    const above = (name: string) => {
        const said = [];
        for (let n = nodes.find(n => n.role?.value === 'menuitem' && n.name?.value === name); n; n = nodes.find(p => p.nodeId === n!.parentId))
            if (!n.ignored && /^menu/.test(n.role?.value)) said.push(`${n.role!.value} ${n.name?.value ?? ''}`.trim());
        return said;
    };
    expect(above('PDF')).toEqual(['menuitem PDF', 'menu Export', 'menuitem Export', 'menu']);
    // A name the page gave it stays, and an item with no submenu says nothing of one.
    await expect(page.locator('#host juel-menu-item[value="insert"]')).toHaveAttribute('aria-label', 'Insert something');
    await expect(page.locator('#host juel-menu-item[value="rename"]')).not.toHaveAttribute('aria-haspopup', /./);
    // Its label changed, its name goes with it.
    await item.evaluate(e => { (e as any).label = 'Save as'; });
    await expect(item).toHaveAttribute('aria-label', 'Save as');
});
