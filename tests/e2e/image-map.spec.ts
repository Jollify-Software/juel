// <juel-image-map> / <juel-hotspot> (src/Display/ImageMap) on its example page, which loads only the small bundle
// dist/site/image-map.js (`node tools/build-site-elements.mjs image-map`): hotspots on their places at any size,
// named buttons and links with labels, pressing, outlines and numbers, the active ring, and the tour with the guide's
// plain buttons (no juel-button on that page).
import { expect, Page, test } from '@playwright/test';

async function open(page: Page) {
    await page.goto('examples/Display/ImageMap/image-map.html');
    await page.waitForFunction(() => customElements.get('juel-image-map') && customElements.get('juel-hotspot'));
    await page.locator('#screen juel-hotspot').first().waitFor();
}

/** A hotspot's box as a share of its map's picture. */
async function share(page: Page, name: string) {
    return page.evaluate(n => {
        const map = document.getElementById('screen')!.shadowRoot!.querySelector('img')!.getBoundingClientRect();
        const r = document.querySelector(`#screen juel-hotspot[name=${n}]`)!.getBoundingClientRect();
        return { x: (r.left - map.left) / map.width, y: (r.top - map.top) / map.height, w: r.width / map.width, h: r.height / map.height };
    }, name);
}

test('hotspots sit on their places in the picture, at any width', async ({ page }) => {
    for (const width of [1000, 420]) {
        await page.setViewportSize({ width, height: 900 });
        await open(page);
        const style = await share(page, 'style');
        // x=1248 y=80 w=336 h=904 in a 1600 × 1000 picture.
        expect(style.x).toBeCloseTo(1248 / 1600, 3);
        expect(style.y).toBeCloseTo(80 / 1000, 3);
        expect(style.w).toBeCloseTo(336 / 1600, 3);
        expect(style.h).toBeCloseTo(904 / 1000, 3);
    }
});

test('each hotspot is a named button or link; focus shows its label', async ({ page }) => {
    await open(page);
    await expect(page.getByRole('button', { name: 'Outline' })).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Present' })).toHaveAttribute('href', '#presented');
    const outline = page.locator('#screen juel-hotspot[name=outline]');
    const label = outline.locator('.label');
    await expect(label).toHaveCSS('opacity', '0');
    await page.getByRole('button', { name: 'Outline' }).focus();
    await expect(label).toHaveCSS('opacity', '1');
    await expect(label).toHaveText('Outline');
    // A whole panel shows its label inside its corner; a small spot (Present, at the top right) below it, leftwards.
    await expect(outline).toHaveAttribute('label-place', 'inside');
    await expect(page.locator('#screen juel-hotspot[name=present]')).toHaveAttribute('label-place', 'below');
    await expect(page.locator('#screen juel-hotspot[name=present]')).toHaveAttribute('label-align', 'end');
});

test('a hotspot shows nothing its name doesn\'t say, and a hidden label takes no room', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await open(page);
    await page.locator('#show-outlines').check();
    // Its button's only words are its name (its number is beside it: WCAG 2.5.3, label in name).
    const texts = await page.locator('#screen juel-hotspot').evaluateAll(spots => spots.map(s => s.shadowRoot!.querySelector('.area')!.textContent!.trim()));
    expect(texts.every(t => t === '')).toBe(true);
    await expect(page.locator('#screen juel-hotspot[name=style] .number')).toBeVisible();
    // No label, hidden until pointed at, widens the page.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('pressing one says which; a link goes where it points', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'The heading' }).click();
    await expect(page.locator('#pressed')).toHaveText('Pressed: The heading');
    await page.getByRole('link', { name: 'Present' }).click();
    await expect(page).toHaveURL(/#presented$/);
});

test('outlines and numbers on every hotspot; activate() moves the ring', async ({ page }) => {
    await open(page);
    const style = page.locator('#screen juel-hotspot[name=style]');
    await page.locator('#show-outlines').check();
    await expect(style).toHaveAttribute('outlined', '');
    await expect(style.locator('.number')).toHaveText('3');
    await expect(style.locator('.number')).toBeVisible();
    await expect(page.locator('#step juel-hotspot')).toHaveAttribute('active', '');
    const active = await page.evaluate(() => (document.getElementById('screen') as any).activate('designer').name);
    expect(active).toBe('designer');
    await expect(page.locator('#screen juel-hotspot[active]')).toHaveCount(1);
});

test('the tour guides round the hotspots, with plain buttons on a page without juel-button', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    const card = page.locator('.visual-guide-tooltip');
    await page.locator('#start-tour').click();
    await expect(card).toContainText('1 of 4');
    await expect(card).toContainText('Every slide, in order.');
    await expect(card.locator('button.guide-next')).toHaveText('Next');
    await card.locator('button.guide-next').click();
    await expect(card).toContainText('Designer');
    // The spotlight is on the Designer hotspot.
    const spot = (await page.locator('#screen juel-hotspot[name=designer]').boundingBox())!;
    const light = (await page.locator('.visual-guide-highlight').boundingBox())!;
    expect(light.x).toBeLessThanOrEqual(spot.x);
    expect(light.x + light.width).toBeGreaterThanOrEqual(spot.x + spot.width - 1);
    await page.keyboard.press('Escape');
    await expect(card).toHaveCount(0);
});
