// <juel-widget> on its example page, which loads only dist/site/widget.js. The other websites are answered here: nothing leaves the page.
import { expect, Page, test } from '@playwright/test';

async function open(page: Page, headers: Record<string, string> = {}) {
    const asked: string[] = [];
    await page.route(url => url.hostname !== 'localhost', route => {
        asked.push(route.request().url());
        return route.fulfill({ contentType: 'text/html', body: `<p id="said">Another website</p><script>
            const tries = {}; for (const [name, f] of Object.entries({ top: () => { top.location = 'about:blank#moved'; }, parent: () => parent.document.title, keep: () => { localStorage.x = 1; return 'kept'; } })) try { tries[name] = f() ?? 'done'; } catch (e) { tries[name] = 'refused'; }
            document.body.dataset.tries = JSON.stringify(tries);</script>` });
    });
    if (Object.keys(headers).length) await page.route('**/widget.html', async route => { const r = await route.fetch(); return route.fulfill({ response: r, headers: { ...r.headers(), ...headers } }); });
    await page.goto('examples/Display/Widget/widget.html');
    await page.waitForFunction(() => !!customElements.get('juel-widget'));
    return asked;
}

test('another website\'s page shows, at the height asked for, and one far down waits', async ({ page }) => {
    const asked = await open(page);
    await expect(page.locator('#page').frameLocator('iframe').locator('#said')).toHaveText('Another website');
    expect(await page.locator('#page').evaluate(el => [el.getBoundingClientRect().height, el.shadowRoot!.querySelector('iframe')!.title])).toEqual([240, 'Book a visit']);
    expect(asked).toEqual(['https://example.org/']);
    await page.locator('#far').scrollIntoViewIfNeeded();
    await expect.poll(() => asked).toContain('https://example.com/');
    // Its own things work; the page round it is out of reach.
    const tries = await page.locator('#page').frameLocator('iframe').locator('body').getAttribute('data-tries');
    expect(JSON.parse(tries!)).toEqual({ top: 'refused', parent: 'refused', keep: 'kept' });
    expect(page.url()).toContain('widget.html');
});

test('pasted code runs, and can\'t read the page or keep anything', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
        const code = '<p id="out"></p><script>const t = []; for (const f of [() => parent.document.title, () => localStorage.length, () => document.cookie]) try { f(); t.push("read"); } catch { t.push("refused"); } out.textContent = t.join(" ");</' + 'script>';
        const el = Object.assign(document.createElement('juel-widget'), { id: 'mine' }); el.appendChild(document.createElement('pre')).textContent = code;
        document.body.prepend(el);
    });
    await expect(page.locator('#mine').frameLocator('iframe').locator('#out')).toHaveText('refused refused refused');
    const button = page.locator('#code').frameLocator('iframe').locator('#b');
    await button.click(); await button.click();
    await expect(button).toHaveText('Pressed 2 times');
    // Not mistaken, later, for code that was stopped.
    await page.waitForTimeout(800);
    await expect(page.locator('#code iframe')).toHaveCount(1);
    // The code itself is never shown on the page.
    expect(await page.locator('#code pre').evaluate(el => el.getBoundingClientRect().height)).toBe(0);
});

test('where the page stops scripts, pasted code\'s stay stopped and the card says so', async ({ page }) => {
    await open(page, { 'content-security-policy': "script-src http://localhost:*" });
    await expect(page.locator('#code .why')).toContainText('needs its own code to run');
    await expect(page.locator('#code iframe')).toHaveCount(0);
    await expect(page.locator('#page iframe')).toHaveCount(1);
});

test('on paper and in a preview it\'s a card with its name and link', async ({ page }) => {
    const asked = await open(page);
    await expect(page.locator('#page iframe')).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('#page iframe')).toBeHidden();
    await expect(page.locator('#page a')).toBeVisible();
    await page.emulateMedia({ media: 'screen' });
    asked.length = 0;
    await page.evaluate(() => {
        const frame = document.createElement('iframe'); frame.id = 'preview'; frame.sandbox.add('allow-scripts');
        frame.srcdoc = `<script src="${document.querySelector('script')!.src}"></` + `script><juel-widget id="p" src="https://preview.example/" label="Book a visit"><a href="https://preview.example/">Open</a></juel-widget><juel-widget id="bad" src="http://preview.example/"></juel-widget>`;
        document.body.prepend(frame);
    });
    const preview = page.frameLocator('#preview');
    await expect(preview.locator('#p .name')).toHaveText('Book a visit');
    await expect(preview.locator('#p .why')).toContainText('presented or published');
    await expect(preview.locator('#bad .why')).toContainText('https://');
    await page.waitForTimeout(400);
    expect(asked).toEqual([]);
});
