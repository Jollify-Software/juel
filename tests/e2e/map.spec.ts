// <juel-map> on its example page, which loads only dist/site/map.js. Every picture of the map is answered here: nothing is asked of
// OpenStreetMap (its rules leave out automatic visitors).
import { expect, Page, test } from '@playwright/test';

const Tile = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAEBgIApD5fRAAAAABJRU5ErkJggg==', 'base64');

/** The example page, its map pictures answered (`gone`: refused), and what was asked for. */
async function open(page: Page, gone = false) {
    const asked: { url: string; referer?: string }[] = [], others: string[] = [];
    await page.route(url => url.hostname !== 'localhost', async route => {
        const url = route.request().url();
        if (!url.startsWith('https://tile.openstreetmap.org/')) { others.push(url); return route.abort(); }
        asked.push({ url, referer: (await route.request().allHeaders()).referer });
        return gone ? route.abort() : route.fulfill({ body: Tile, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } });
    });
    await page.goto('examples/Map/place.html');
    await page.waitForFunction(() => !!customElements.get('juel-map'));
    return { asked, others };
}

test('the live map takes the picture\'s place, at its size, with the pin in the middle and the credit showing', async ({ page }) => {
    const { asked, others } = await open(page);
    const map = page.locator('#hall');
    await expect(map).toHaveAttribute('showing', '');
    const box = await map.evaluate(el => {
        const root = el.shadowRoot!, live = root.querySelector('.map')!.getBoundingClientRect(), picture = el.querySelector('img')!.getBoundingClientRect(), pin = root.querySelector('.juel-map-pin')!.getBoundingClientRect();
        return { live: [live.width, live.height], picture: [picture.width, picture.height], tip: [Math.round(pin.left + 14 - live.left), Math.round(pin.top + 37 - live.top)], tile: root.querySelector('.leaflet-tile')!.getBoundingClientRect().width };
    });
    expect(box.live).toEqual(box.picture);
    expect(box.tip).toEqual([320, 160]);
    // The page's own `img { max-width: 50px }` doesn't reach the map's.
    expect(box.tile).toBe(256);
    await expect(map.getByRole('link', { name: '© OpenStreetMap contributors' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Map: Village hall' }).first()).toBeVisible();
    // Only the map's pictures leave the page, and each says which website asks.
    expect(others).toEqual([]);
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every(a => /^http:\/\/localhost/.test(a.referer ?? ''))).toBe(true);
    // The map far down the page (zoom 5) has asked for nothing.
    expect(asked.some(a => a.url.includes('/5/'))).toBe(false);
});

test('on paper it\'s the picture', async ({ page }) => {
    await open(page);
    await expect(page.locator('#hall')).toHaveAttribute('showing', '');
    await page.emulateMedia({ media: 'print' });
    expect(await page.locator('#hall').evaluate(el => [getComputedStyle(el.shadowRoot!.querySelector('.map')!).display, getComputedStyle(el.querySelector('img')!).visibility])).toEqual(['none', 'visible']);
});

test('when the map service doesn\'t answer, it\'s the picture', async ({ page }) => {
    await open(page, true);
    const map = page.locator('#hall');
    await expect.poll(() => map.evaluate(el => (el.shadowRoot!.querySelector('.map') as HTMLElement).hidden)).toBe(true);
    await expect(map.locator('img').first()).toBeVisible();
    await expect(map).not.toHaveAttribute('showing', '');
    // With no picture in it, it says so.
    await page.locator('#bare').scrollIntoViewIfNeeded();
    await expect.poll(() => page.locator('#bare').evaluate(el => el.shadowRoot!.querySelector('.none')?.textContent)).toBe('The map couldn\'t be reached.');
});

test('live="press" waits to be asked', async ({ page }) => {
    await open(page);
    const map = page.locator('#press');
    await map.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await expect(map).not.toHaveAttribute('showing', '');
    await map.getByRole('button', { name: 'Show the live map' }).click();
    await expect(map).toHaveAttribute('showing', '');
    await expect(map.getByRole('button', { name: 'Show the live map' })).toHaveCount(0);
});

test('a page that can\'t say who it is shows the picture and asks for nothing', async ({ page }) => {
    const { asked } = await open(page);
    await page.waitForTimeout(300);
    const before = asked.length;
    await page.evaluate(() => {
        const frame = document.createElement('iframe');
        frame.setAttribute('sandbox', 'allow-scripts');
        frame.name = 'shut';
        frame.srcdoc = `<script src="${new URL('../../dist/site/map.js', location.href)}"></script><juel-map at="1,2" zoom="7"><img alt="Map" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='32'/%3E"></juel-map>`;
        document.body.prepend(frame);
    });
    const shut = page.frameLocator('iframe');
    await expect(shut.locator('juel-map img')).toBeVisible();
    await page.waitForTimeout(700);
    await expect(shut.locator('juel-map')).not.toHaveAttribute('showing', '');
    expect(asked.slice(before).some(a => a.url.includes('/7/'))).toBe(false);
});

test('its keys move and zoom the map, and are the map\'s alone', async ({ page }) => {
    await open(page);
    const map = page.locator('#hall');
    await expect(map).toHaveAttribute('showing', '');
    await page.evaluate(() => { (window as any).heard = []; window.addEventListener('keydown', e => (window as any).heard.push(e.key)); });
    const view = () => map.evaluate(el => { const v = (el as any).view; return { lng: v.centre.lng as number, zoom: v.zoom as number }; });
    const before = await view();
    await map.locator('.map').focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await view()).lng).toBeGreaterThan(before.lng);
    await page.keyboard.press('+');
    await expect.poll(async () => (await view()).zoom).toBe(before.zoom + 1);
    await page.keyboard.press('PageDown');
    expect(await page.evaluate(() => (window as any).heard)).toEqual(['PageDown']);
});

test('it lies over its own picture, however small that is kept, and waits while it\'s hidden', async ({ page }) => {
    const { asked } = await open(page);
    await page.evaluate(() => {
        const slide = document.createElement('section');
        slide.style.cssText = 'position:fixed;inset:0;visibility:hidden;background:#fff;z-index:9';
        slide.innerHTML = '<juel-map id="slide" at="1,2" zoom="7"><p><img alt="Map" style="max-width:100%;width:auto;height:150px" src="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'640\' height=\'320\'/%3E"></p></juel-map>';
        document.body.append(slide);
    });
    await page.waitForTimeout(500);
    expect(asked.some(a => a.url.includes('/7/'))).toBe(false);
    await page.locator('#slide').evaluate(el => { el.parentElement!.style.visibility = 'visible'; });
    await expect(page.locator('#slide')).toHaveAttribute('showing', '');
    const box = await page.locator('#slide').evaluate(el => [el.shadowRoot!.querySelector('.map')!, el.querySelector('img')!].map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); }));
    expect(box[0]).toEqual(box[1]);
    expect(box[1][2]).toBe(300);
});

test('a press puts a movable pin down, keeping the zoom, and the map is given as a picture', async ({ page }) => {
    await open(page);
    const map = page.locator('#bare');
    await map.scrollIntoViewIfNeeded();
    await expect(map).toHaveAttribute('showing', '');
    await page.evaluate(() => { (window as any).moved = []; document.addEventListener('pin-moved', e => (window as any).moved.push((e as CustomEvent).detail)); });
    await map.getByRole('button', { name: 'Zoom in' }).click();
    await expect.poll(() => map.evaluate((el: any) => el.view.zoom)).toBe(17);
    const box = (await map.boundingBox())!;
    await page.waitForTimeout(400);
    await page.mouse.click(box.x + 200, box.y + 120);
    await expect.poll(() => page.evaluate(() => (window as any).moved.length)).toBe(1);
    await page.waitForTimeout(300);
    const now = await map.evaluate((el: any) => {
        const live = el.shadowRoot.querySelector('.map').getBoundingClientRect(), pin = el.shadowRoot.querySelector('.juel-map-pin').getBoundingClientRect();
        return { zoom: el.view.zoom, tip: [Math.round(pin.left + 14 - live.left), Math.round(pin.top + 37 - live.top)], at: el.at };
    });
    expect(now.zoom).toBe(17);
    expect(Math.abs(now.tip[0] - 200) + Math.abs(now.tip[1] - 120)).toBeLessThanOrEqual(2);
    expect(now.at).toMatch(/^51\.\d+,-?0\.\d+$/);
    // The picture: the map's size, its pin where it is, and a light strip with the credit at the foot.
    const picture = await map.evaluate(async (el: any) => {
        const bitmap = await createImageBitmap(await el.picture()), canvas = document.createElement('canvas');
        canvas.width = bitmap.width; canvas.height = bitmap.height;
        const draw = canvas.getContext('2d')!;
        draw.drawImage(bitmap, 0, 0);
        return { size: [bitmap.width, bitmap.height], pin: [...draw.getImageData(200, 120 - 7, 1, 1).data], elsewhere: [...draw.getImageData(20, 200, 1, 1).data] };
    });
    expect(picture.size).toEqual([Math.round(box.width), Math.round(box.height)]);
    expect(picture.pin.slice(0, 3)).toEqual([198, 40, 40]);
    expect(picture.elsewhere.slice(0, 3)).not.toEqual([198, 40, 40]);
});
