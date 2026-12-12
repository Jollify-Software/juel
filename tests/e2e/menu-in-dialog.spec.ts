// juel-menu inside a modal <dialog> (as an app's New dialog has More ▾): Escape closes the menu only, not the dialog,
// and focus goes back to the trigger; ArrowDown on the trigger of a menu a click opened goes into it.
// Nadia's round 2, N2: Escape on More ▾ closed the whole New dialog and lost what was typed.
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
    await page.goto('examples/Menus/Menu/context-menu.html');
    await page.waitForFunction(() => (window as any).exampleReady);
    await page.evaluate(() => {
        const dialog = document.createElement('dialog');
        dialog.id = 'dlg';
        dialog.innerHTML = `<input id="title" value="Typed title">
            <juel-menu trigger="click">
                <button slot="trigger" id="more">More ▾</button>
                <juel-menu-item value="layout" label="Virtual layout"></juel-menu-item>
                <juel-menu-item value="vr" label="VR presentation"></juel-menu-item>
            </juel-menu>`;
        document.body.append(dialog);
        dialog.showModal();
    });
});

const menuOpen = (page) => page.evaluate(() => (document.querySelector('#dlg juel-menu') as any).opened);
const dialogOpen = (page) => page.evaluate(() => (document.getElementById('dlg') as HTMLDialogElement).open);

test('Escape in an open menu closes the menu, not the dialog', async ({ page }) => {
    await page.click('#more');
    await expect.poll(() => menuOpen(page)).toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(() => menuOpen(page)).toBe(false);
    expect(await dialogOpen(page)).toBe(true);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('more');
    // A second Escape, with the menu shut, is the dialog's again.
    await page.keyboard.press('Escape');
    await expect.poll(() => dialogOpen(page)).toBe(false);
});

test('ArrowDown on the trigger of a menu a click opened goes into it', async ({ page }) => {
    await page.click('#more');
    await expect.poll(() => menuOpen(page)).toBe(true);
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('value'))).toBe('layout');
});
