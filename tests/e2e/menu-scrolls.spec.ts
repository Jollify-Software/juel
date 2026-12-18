// juel-menu with more items than fit in the window (Jollify's Insert on a 1280 x 800 laptop): it scrolls, so a mouse can
// reach the last one, and a submenu still opens beside it. A menu that fits isn't changed.
import { expect, Page, test } from '@playwright/test';

async function open(page: Page, items: number) {
    await page.setViewportSize({ width: 1280, height: 600 });
    await page.goto('examples/Menus/Menu/context-menu.html');
    await page.waitForFunction(() => (window as any).exampleReady);
    await page.evaluate(count => {
        document.body.insertAdjacentHTML('afterbegin', `<juel-menu id="long" trigger="click"><button slot="trigger" id="insert">Insert</button>
            <juel-menu-item label="For a paper ▸" id="paper"><juel-menu-item value="cite" label="Reference"></juel-menu-item><juel-menu-item value="index" label="Index entry"></juel-menu-item></juel-menu-item>
            ${Array.from({ length: count }, (_, i) => `<juel-menu-item value="i${i}" label="Item ${i}"></juel-menu-item>`).join('')}</juel-menu>`);
        document.querySelector('#long')!.addEventListener('menu-select', e => { (window as any).chosen = (e as CustomEvent).detail.value; });
    }, items);
    await page.click('#insert');
}
const part = (page: Page) => page.locator('#long').evaluate(el => {
    const c = el.shadowRoot!.querySelector('[part="content"]') as HTMLElement, box = c.getBoundingClientRect();
    return { top: box.top, bottom: box.bottom, scrolls: c.hasAttribute('data-scrolls'), room: c.scrollHeight > c.clientHeight };
});

test('a menu taller than the window scrolls, and its last item can be clicked', async ({ page }) => {
    await open(page, 40);
    await expect.poll(async () => (await part(page)).scrolls).toBe(true);
    const box = await part(page);
    expect(box.bottom).toBeLessThanOrEqual(600);
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.room).toBe(true);
    await page.mouse.move(60, box.bottom - 40);
    await page.mouse.wheel(0, 5000);
    const last = page.locator('#long > juel-menu-item[value="i39"]');
    await expect.poll(async () => { const b = (await last.boundingBox())!; return b.y + b.height <= 600; }).toBe(true);
    await last.click();
    expect(await page.evaluate(() => (window as any).chosen)).toBe('i39');
});

test('its submenu opens beside it, whole, and can be used', async ({ page }) => {
    await open(page, 40);
    await expect.poll(async () => (await part(page)).scrolls).toBe(true);
    await page.hover('#paper');
    const sub = page.locator('#paper > juel-menu-item[value="index"]');
    await expect(sub).toBeVisible();
    const item = (await page.locator('#paper').boundingBox())!, box = (await sub.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(item.x + item.width - 2);
    // What's under the pointer there is the submenu's item, so it isn't cut off.
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.getAttribute('value'), [box.x + 20, box.y + box.height / 2])).toBe('index');
    await sub.click();
    expect(await page.evaluate(() => (window as any).chosen)).toBe('index');
});

test('a menu that fits is as it was', async ({ page }) => {
    await open(page, 5);
    await expect(page.locator('#long > juel-menu-item[value="i4"]')).toBeVisible();
    expect(await part(page)).toMatchObject({ scrolls: false });
    await page.hover('#paper');
    await expect(page.locator('#paper')).not.toHaveAttribute('submenu-side', 'window');
    expect(await part(page)).toMatchObject({ scrolls: false });
});
