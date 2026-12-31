// juel-toolbar `over-top`: with no room above its anchor inside the boundary, an anchored
// toolbar goes up past the boundary's top (over a title bar) instead of flipping below,
// isn't cut off by what it stands in, and hides while its anchor is scrolled away.
import { expect, Page, test } from '@playwright/test';

async function open(page: Page, overTop: number) {
    await page.goto('examples/Navigation/Toolbar/toolbar.html');
    await page.waitForFunction(() => customElements.get('juel-toolbar'));
    await page.evaluate(async overTop => {
        document.body.innerHTML = `<div style="height: 60px"></div>
            <div id="pane" style="overflow: auto; height: 300px; width: 500px"><div id="sheet" style="position: relative; height: 900px">
                <h2 id="head" style="margin: 0; height: 30px">Heading</h2><p id="next" style="margin: 0; height: 20px">Next line</p>
                <juel-toolbar id="bar" boundary="#pane" style="--toolbar-padding: 2px"><button style="height: 30px">B</button></juel-toolbar></div></div>`;
        document.body.style.margin = '0';
        const bar = document.getElementById('bar') as any;
        bar.overTop = overTop;
        bar.anchor = () => document.getElementById('head')!.getBoundingClientRect();
        await bar.updateComplete;
    }, overTop);
    await expect(page.locator('#bar')).toHaveAttribute('data-placement', /./);
}
const box = (page: Page, id: string) => page.locator(`#${id}`).evaluate(el => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });

test('without it, the toolbar flips below, over the next line', async ({ page }) => {
    await open(page, 0);
    await expect(page.locator('#bar')).toHaveAttribute('data-placement', 'bottom');
});

test('with it, the toolbar goes up past the boundary, whole', async ({ page }) => {
    await open(page, 60);
    await expect(page.locator('#bar')).toHaveAttribute('data-placement', 'top');
    const bar = await box(page, 'bar'), head = await box(page, 'head');
    expect(bar.bottom).toBeLessThanOrEqual(head.top);
    expect(bar.top).toBeLessThan((await box(page, 'pane')).top);
    // Its top edge can be pressed: the pane's overflow doesn't cut it off.
    expect(await page.evaluate(() => { const r = document.getElementById('bar')!.getBoundingClientRect(); return document.elementFromPoint(r.left + 3, r.top + 4)?.closest('#bar') !== null; })).toBe(true);
});

test('it hides while its anchor is scrolled out of the boundary, and comes back', async ({ page }) => {
    await open(page, 60);
    const scroll = (top: number) => page.evaluate(top => { document.getElementById('pane')!.scrollTop = top; return (document.getElementById('bar') as any).reposition(); }, top);
    await scroll(200);
    await expect(page.locator('#bar')).toBeHidden();
    await scroll(0);
    await expect(page.locator('#bar')).toBeVisible();
});
