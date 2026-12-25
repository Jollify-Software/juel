// juel-menu: a letter typed in an open menu goes to the next item starting with it, as a computer's own menus do.
import { expect, test } from '@playwright/test';

test('a letter goes to the next item starting with it, the same letter again to the one after, and a word to its item', async ({ page }) => {
    await page.goto('examples/Menus/Menu/context-menu.html');
    await page.waitForFunction(() => (window as any).exampleReady);
    await page.evaluate(() => {
        const host = document.createElement('div');
        host.id = 'host';
        document.body.append(host);
        host.attachShadow({ mode: 'open' }).innerHTML = `
            <juel-menu trigger="click">
                <button slot="trigger">Insert</button>
                <juel-menu-item value="picture" label="Picture"></juel-menu-item>
                <juel-menu-item value="table" label="Table"></juel-menu-item>
                <juel-menu-item value="chart" label="Chart"></juel-menu-item>
                <juel-menu-item value="gone" label="Callout" disabled></juel-menu-item>
                <juel-menu-item value="columns" label="Columns"></juel-menu-item>
                <div><button role="menuitem" value="timeline">Timeline</button></div>
            </juel-menu>`;
    });
    const focused = () => page.evaluate(() => document.getElementById('host')!.shadowRoot!.activeElement?.getAttribute('value'));
    await page.mouse.move(0, 0);
    await page.locator('#host button[slot="trigger"]').focus();
    await page.keyboard.press('ArrowDown');
    await expect.poll(focused).toBe('picture');
    const pause = () => page.waitForTimeout(800);

    await page.keyboard.press('c');
    expect(await focused()).toBe('chart');
    // The same letter again: the next one, past the one that can't be chosen, and round again.
    await page.keyboard.press('c');
    expect(await focused()).toBe('columns');
    await page.keyboard.press('c');
    expect(await focused()).toBe('chart');
    await pause();
    // A word, typed without a pause: Table, not Timeline.
    await page.keyboard.type('ti');
    expect(await focused()).toBe('timeline');
    await pause();
    await page.keyboard.type('TA');
    expect(await focused()).toBe('table');
    await pause();
    // Nothing starts with it, or it's a shortcut: it stays where it is, and the menu stays open.
    await page.keyboard.press('z');
    await page.keyboard.press('Control+c');
    expect(await focused()).toBe('table');
});

test('letters typed in a text box the menu holds stay in the box', async ({ page }) => {
    await page.goto('examples/Menus/Menu/context-menu.html');
    await page.waitForFunction(() => (window as any).exampleReady);
    await page.evaluate(() => {
        const host = document.createElement('div');
        host.id = 'host';
        document.body.append(host);
        host.attachShadow({ mode: 'open' }).innerHTML = `
            <juel-menu trigger="click">
                <button slot="trigger">Insert</button>
                <input aria-label="Find">
                <juel-text label="Name"></juel-text>
                <juel-menu-item value="table" label="Table"></juel-menu-item>
                <juel-menu-item value="chart" label="Chart"></juel-menu-item>
            </juel-menu>`;
    });
    await page.locator('#host button[slot="trigger"]').click();
    // Its own box, and one inside another component.
    for (const box of [page.locator('#host input').first(), page.locator('#host juel-text input')]) {
        await box.click();
        await page.keyboard.type('chat');
        await expect(box).toHaveValue('chat');
    }
});
