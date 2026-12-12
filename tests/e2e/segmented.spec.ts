// juel-segmented, on examples/Buttons/Segmented/segmented.html.
import { expect, test } from '@playwright/test';

test('segmented: a click and the arrow keys choose; value-changed says so', async ({ page }) => {
    await page.goto('examples/Buttons/Segmented/segmented.html');
    await page.waitForFunction(() => (window as any).exampleReady);
    const align = page.locator('#align');
    await expect(align.getByRole('radio')).toHaveCount(4);
    await expect(align.getByRole('radio', { name: 'Left' })).toHaveAttribute('aria-checked', 'true');
    // The radio is the inner <button>: the host is no role and no tab stop of its own (axe nested-interactive).
    await expect(align.locator('juel-button[role], juel-button[tabindex], juel-button[aria-checked]')).toHaveCount(0);
    await align.locator('juel-button[data-value="center"]').click();
    await expect(page.locator('#log')).toHaveText('align: center');
    await expect(align.getByRole('radio', { name: 'Left' })).toHaveAttribute('aria-checked', 'false');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#log')).toHaveText('align: right');
    await page.keyboard.press('End');
    await expect(page.locator('#log')).toHaveText('align: justify');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#log')).toHaveText('align: left');
    // Only the chosen one is in the tab order.
    await expect(align.locator('juel-button button[tabindex="0"]')).toHaveCount(1);
    await expect(align.getByRole('radio', { name: 'Left' })).toBeFocused();
    // Choosing the chosen one again does nothing without clearable...
    await align.locator('juel-button[data-value="left"]').click();
    await expect(page.locator('#log')).toHaveText('align: left');
});

test('segmented: wrap takes more rows; without it the same options run out of the container', async ({ page }) => {
    await page.goto('examples/Buttons/Segmented/segmented.html');
    await page.waitForFunction(() => (window as any).exampleReady);
    const read = () => page.evaluate(() => {
        const s = document.getElementById('wrapped') as any, right = s.parentElement.getBoundingClientRect().right;
        const buttons = Array.from(s.shadowRoot.querySelectorAll('juel-button')) as HTMLElement[];
        return { off: buttons.filter(b => b.getBoundingClientRect().right > right + 1).length, rows: new Set(buttons.map(b => Math.round(b.getBoundingClientRect().top))).size };
    });
    const wrapped = await read();
    expect(wrapped.off).toBe(0);
    expect(wrapped.rows).toBeGreaterThan(1);
    await page.evaluate(async () => { const s = document.getElementById('wrapped') as any; s.wrap = false; await s.updateComplete; });
    const plain = await read();
    expect(plain.off).toBeGreaterThan(0);
    expect(plain.rows).toBe(1);
});

test('segmented: clearable clears on a second click', async ({ page }) => {
    await page.goto('examples/Buttons/Segmented/segmented.html');
    await page.waitForFunction(() => (window as any).exampleReady);
    const weight = page.locator('#weight');
    await weight.locator('juel-button[data-value="bold"]').click();
    await expect(page.locator('#log')).toHaveText('weight: bold');
    await weight.locator('juel-button[data-value="bold"]').click();
    await expect(page.locator('#log')).toHaveText('weight: null');
    await expect(weight.locator('juel-button button[aria-checked="true"]')).toHaveCount(0);
});

test('segmented: stretch shares the width; without it the group keeps its own size', async ({ page }) => {
    await page.goto('examples/Buttons/Segmented/segmented.html');
    await page.waitForFunction(() => (window as any).exampleReady);
    const widths = (id: string) => page.locator(`#${id} juel-button`).evaluateAll(bs => bs.map(b => Math.round(b.getBoundingClientRect().width)));
    const stretched = await widths('stretched');
    expect(stretched).toHaveLength(3);
    expect(Math.abs(stretched.reduce((a, b) => a + b, 0) - 240)).toBeLessThanOrEqual(4);
    expect(Math.max(...stretched) - Math.min(...stretched)).toBeLessThanOrEqual(1);
    const host = await page.locator('#align').evaluate(e => e.getBoundingClientRect().width);
    expect(host).toBeLessThan(page.viewportSize()!.width / 2);
    // The inner button fills its share, so the chosen one's highlight isn't a patch at one end of it.
    const gaps = await page.locator('#stretched juel-button').evaluateAll(bs => bs.map(b => Math.round(b.clientWidth - b.shadowRoot!.querySelector('button')!.getBoundingClientRect().width)));
    expect(gaps).toEqual([0, 0, 0]);
});

test('segmented: a long label stays on one line in a narrow container', async ({ page }) => {
    await page.goto('examples/Buttons/Segmented/segmented.html');
    await page.waitForFunction(() => (window as any).exampleReady);
    // As an app's tool bar: a wrapping flex row narrower than the group (nine tools in 520px).
    const heights = await page.evaluate(async () => {
        const box = document.createElement('div');
        box.style.cssText = 'display:flex;flex-wrap:wrap;width:520px';
        box.innerHTML = '<juel-segmented label="Tool"></juel-segmented><juel-segmented label="One"></juel-segmented>';
        document.body.append(box);
        const [tools, one] = [...box.querySelectorAll('juel-segmented')] as any[];
        tools.options = ['Select', 'Room', 'Room (any shape)', 'Wall', 'Ground', 'Stairs', 'Door', 'Model', 'Platform'].map(label => ({ value: label, label }));
        one.options = [{ value: 'select', label: 'Select' }];
        for (const seg of [tools, one]) {
            await seg.updateComplete;
            await Promise.all([...seg.shadowRoot.querySelectorAll('juel-button')].map((b: any) => b.updateComplete));
        }
        return [tools, one].map(seg => Math.round(seg.getBoundingClientRect().height));
    });
    // The nine-tool group is as tall as a one-word one: no label wrapped onto more lines.
    expect(heights[0], `heights ${heights}`).toBe(heights[1]);
});
