// The website files (dist/site/, QUESTIONS §103 Q4): each element a generated page can hold, built on its own, works
// on its own example page in place of all of juel.js, and every file together (with juel-site.js) works on one page.
// juel.js is served as the site file(s) instead, so each example runs exactly as a Jollify website would load it.
import { expect, Page, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const dist = path.join(__dirname, '..', '..', 'dist');
const manifest = JSON.parse(fs.readFileSync(path.join(dist, 'site', 'elements.json'), 'utf8')) as { folder: string; files: Record<string, string[]> };
const Pages: Record<string, string> = {
    'accordion.js': 'examples/Navigation/Accordion/accordion.html',
    'chart.js': 'examples/Visualization/Chart/bar.html',
    'code.js': 'examples/Utilities/CodeHighlight/highlight.html',
    'contents.js': 'examples/Document/Contents/contents.html',
    'diagram.js': 'examples/Visualization/Diagram/diagram.html',
    'dialog.js': 'examples/Dialog/DialogManager/dialog-manager.html',
    'flip.js': 'examples/Display/Flip/flip.html',
    // Loads dist/site/image-map.js itself (no juel.js), as learn.jollify.app does.
    'image-map.js': 'examples/Display/ImageMap/image-map.html',
    // Loads dist/site/map.js itself, as a website does.
    'map.js': 'examples/Map/place.html',
    // Loads dist/site/widget.js itself, as a website does.
    'widget.js': 'examples/Display/Widget/widget.html',
    'math.js': 'examples/Display/MathMusic/math-music.html',
    'media.js': 'examples/Display/Media/media.html',
    'music.js': 'examples/Display/MathMusic/math-music.html',
    'particles.js': 'examples/Display/Particles/particles.html',
    'quiz.js': 'examples/Quiz/quiz.html',
    'scroll-top.js': 'examples/Utilities/scroll-top.html',
    'shape.js': 'examples/Display/Shape/shape.html',
    'tabs.js': 'examples/Navigation/Tabs/tabs.html',
};

/** Elements that only carry data for another and draw nothing of their own: defined is enough. */
const Quiet = ['juel-chart-series'];

/** Opens `url` with juel.js replaced by `files` (dist/site/ names, or juel-site.js), one after another. */
async function openWith(page: Page, url: string, files: string[]) {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    const body = files.map(f => fs.readFileSync(f === 'juel-site.js' ? path.join(dist, f) : path.join(dist, manifest.folder, f), 'utf8')).join('\n;\n');
    await page.route('**/dist/juel.js', route => route.fulfill({ contentType: 'text/javascript', body }));
    await page.goto(url);
    await page.waitForTimeout(1500);
    return errors;
}

/** Each of `tags` on the page: defined, and drawn (something in its shadow root). */
async function drawn(page: Page, tags: string[]) {
    return page.evaluate(tags => tags.filter(t => document.querySelector(t)).map(t => {
        const el = document.querySelector(t)!;
        return { tag: t, defined: !!customElements.get(t), drawn: !!el.shadowRoot?.childNodes.length || !!el.children.length };
    }), tags);
}

test('every element a website can hold has a file, and every file is in the manifest', () => {
    expect(Object.keys(manifest.files).sort()).toEqual(Object.keys(Pages).sort());
    for (const file of Object.keys(manifest.files)) expect(fs.existsSync(path.join(dist, manifest.folder, file))).toBe(true);
});

for (const [file, url] of Object.entries(Pages)) {
    test(`${file} on its own draws its elements on ${path.basename(url)}`, async ({ page }) => {
        const errors = await openWith(page, url, [file]);
        const found = await drawn(page, manifest.files[file]);
        expect(found.length, `${url} has none of ${manifest.files[file].join(', ')}`).toBeGreaterThan(0);
        for (const f of found) expect(f, f.tag).toEqual({ tag: f.tag, defined: true, drawn: !Quiet.includes(f.tag) || f.drawn });
        if (file === 'chart.js') expect(await page.evaluate(() => document.querySelector('juel-chart')!.shadowRoot!.querySelectorAll('rect').length), 'the bars').toBeGreaterThanOrEqual(8);
        // The page's own scripts may call juel.js's global API, which a site file doesn't have: only an error from
        // the elements themselves counts (a second definition, or anything thrown while defining or drawing).
        expect(errors.filter(e => !/\bjuel is not defined|Cannot read properties of undefined \(reading '(?:toast|audio|icon|demo|diagram)'\)/.test(e))).toEqual([]);
    });
}

test('every file at once (two define juel-button) and juel-site.js: no element is defined twice, and all draw', async ({ page }) => {
    const files = ['juel-site.js', ...Object.keys(manifest.files)];
    const errors = await openWith(page, Pages['quiz.js'], files);
    expect(errors.filter(e => /already been (?:used|defined)|NotSupportedError/.test(e))).toEqual([]);
    const all = [...new Set(Object.values(manifest.files).flat())];
    const defined = await page.evaluate(all => all.filter(t => !customElements.get(t)), all);
    expect(defined, 'not defined').toEqual([]);
    for (const f of await drawn(page, ['juel-quiz', 'juel-button'])) expect(f, f.tag).toEqual({ tag: f.tag, defined: true, drawn: true });
});

test('shape.js brings the icons: a shape with an icon\'s name is that icon, in its own fill, and not a plain circle', async ({ page }) => {
    await page.setContent('<body><juel-shape type="users" style="--fill:#2a6f97;width:120px;height:120px"></juel-shape></body>');
    await page.addScriptTag({ path: path.join(dist, manifest.folder, 'shape.js') });
    const fill = () => page.evaluate(() => { const icon = document.querySelector('juel-shape')?.shadowRoot?.querySelector('[part="shape"] svg path'); return icon ? getComputedStyle(icon).fill : 'no icon'; });
    await expect.poll(fill).toBe('rgb(42, 111, 151)');
});

test('scroll-top.js: nothing at the top; further down a button in the page\'s colours, which goes back up', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openWith(page, Pages['scroll-top.js'], ['scroll-top.js']);
    const button = page.getByRole('button', { name: 'Back to the top' });
    await expect(page.locator('juel-scroll-top button')).toBeHidden();
    await page.evaluate(() => scrollTo(0, 900));
    await expect(button).toBeVisible();
    await expect(button).toHaveCSS('background-color', 'rgb(42, 33, 28)');
    await button.click();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await expect(page.locator('juel-scroll-top button')).toBeHidden();
});
