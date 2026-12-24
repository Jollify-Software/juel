// juel-check on its example page: a click anywhere from the box to the end of its label ticks it.
import { expect, test } from '@playwright/test';

test('check: a click between the box and its label, or just above the words, changes it', async ({ page }) => {
    await page.goto('examples/Editors/Check/check.html');
    const check = page.locator('juel-check[label="Yes?"]').first();
    const value = () => check.evaluate(e => (e as HTMLElement & { value: boolean }).value);
    const { box, label } = await check.evaluate(e => {
        const of = (s: string) => { const r = e.shadowRoot!.querySelector(s)!.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
        return { box: of('input'), label: of('label') };
    });
    const middle = (box.top + box.bottom) / 2;
    for (const [x, y] of [[box.left + 12, middle], [box.right + 2, middle], [box.right + 8, middle], [label.right - 4, middle], [label.right - 4, box.top + 1]]) {
        const was = await value();
        await page.mouse.click(x, y);
        expect(await value(), `${x - box.left}, ${y - box.top} from the box's corner`).toBe(!was);
    }
});
