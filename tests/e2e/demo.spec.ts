// juel.demo (src/_Modules/Demo) on its example page (examples/_Modules/demo.html):
// the ghost hand plays a script with real-looking events (a menu and its
// submenu, a drag with pointer capture inside a scaled iframe, HTML
// drag-and-drop, typing, a key, a click); the person's own clicks pause it and
// don't reach the page; Escape stops it; a missing target fails it; the bar's
// step button plays one step; and coach mode waits for the person.
import { expect, Page, test } from '@playwright/test';

async function open(page: Page) {
    await page.goto('examples/_Modules/demo.html');
    await page.waitForFunction(() => (window as any).juel?.demo && customElements.get('juel-menu'));
    await page.evaluate(() => {
        (window as any).ends = [];
        document.addEventListener('demo-end', (e: any) => (window as any).ends.push(e.detail));
    });
}

const ends = (page: Page) => page.evaluate(() => (window as any).ends as { result: string; index: number; error?: string }[]);

test('plays the whole script: menus, a drag in a scaled iframe, drag-and-drop, typing, a click', async ({ page }) => {
    await open(page);
    await page.evaluate(() => (window as any).juel.demo.play((window as any).demoScript, { speed: 4 }));
    await expect(page.locator('juel-ghost')).toHaveCount(1);
    await expect(page.locator('juel-demo-bar')).toHaveCount(1);
    await expect.poll(async () => (await ends(page)).length, { timeout: 45_000 }).toBe(1);
    expect((await ends(page))[0]).toMatchObject({ result: 'finished' });
    // The submenu opened as the hand came onto Reveal ▸, and Fade in was chosen.
    await expect(page.locator('#chosen')).toHaveText('fade-in');
    // The letter was dragged 40 px up on the page: 40 / 0.75 in the scaled iframe, through pointer capture.
    const moved = await page.evaluate(() => (document.getElementById('slide') as HTMLIFrameElement).contentDocument!.querySelector<HTMLElement>('.char-3')!.dataset.moved);
    const [dx, dy] = moved!.split(',').map(Number);
    expect(Math.abs(dx)).toBeLessThanOrEqual(2);
    expect(dy).toBeGreaterThanOrEqual(-56);
    expect(dy).toBeLessThanOrEqual(-50);
    // The third row went to the top (HTML drag-and-drop).
    await expect(page.locator('#rows')).toHaveAttribute('data-order', 'cab');
    // Typed into the editable note and the field; Done was clicked once.
    await expect(page.locator('#note')).toHaveText('Hello');
    await expect(page.locator('#field')).toHaveValue('Typed');
    await expect(page.locator('#done-count')).toHaveText('1');
    // The hand and bar have gone, and pointer capture is the browser's own again.
    await expect(page.locator('juel-ghost')).toHaveCount(0);
    await expect(page.locator('juel-demo-bar')).toHaveCount(0);
    const patched = await page.evaluate(() => Element.prototype.setPointerCapture.toString().includes('[native code]'));
    expect(patched).toBe(true);
});

test('a real click pauses it and never reaches the page; Escape stops it', async ({ page }) => {
    await open(page);
    await page.evaluate(() => (window as any).juel.demo.play([
        { say: 'One.' }, { say: 'Two.' }, { say: 'Three.' },
    ], { speed: 0.5 }));
    await expect(page.locator('juel-demo-bar')).toBeVisible();
    await page.locator('#done').click({ force: true });
    await expect(page.locator('#done-count')).toHaveText('0');
    await expect(page.locator('juel-demo-bar .play, juel-demo-bar >> .play')).toHaveCount(1);
    expect(await page.evaluate(() => (window as any).juel.demo.active()?.paused)).toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await ends(page)).length).toBe(1);
    expect((await ends(page))[0]).toMatchObject({ result: 'stopped', index: 0 });
    await expect(page.locator('juel-demo-bar')).toHaveCount(0);
});

test('a target that never comes fails it, saying which step', async ({ page }) => {
    await open(page);
    await page.evaluate(() => (window as any).juel.demo.play([{ say: 'Hi.' }, { click: '#nope', timeout: 300 }], { speed: 8 }));
    await expect.poll(async () => (await ends(page)).length, { timeout: 10_000 }).toBe(1);
    const end = (await ends(page))[0];
    expect(end.result).toBe('failed');
    expect(end.index).toBe(1);
    expect(end.error).toMatch(/Step 2 \(click\): "#nope" isn't on the page/);
});

test('started paused, the step button plays one step and pauses again', async ({ page }) => {
    await open(page);
    await page.evaluate(() => (window as any).juel.demo.play([
        { click: '#done', say: 'Press Done.' }, { click: '#done' }, { click: '#done' },
    ], { speed: 4, paused: true }));
    const bar = page.locator('juel-demo-bar');
    await expect(bar).toContainText('1 of 3');
    await bar.locator('.step').click();
    await expect(page.locator('#done-count')).toHaveText('1');
    await expect(bar).toContainText('2 of 3');
    // It waits, paused, on step 2.
    await page.waitForTimeout(800);
    await expect(page.locator('#done-count')).toHaveText('1');
    await bar.locator('.play').click();
    await expect.poll(async () => (await ends(page)).length, { timeout: 10_000 }).toBe(1);
    await expect(page.locator('#done-count')).toHaveText('3');
});

test('coach mode rings each target and waits for the person', async ({ page }) => {
    await open(page);
    await page.evaluate(() => (window as any).juel.demo.coach([
        { click: '#done', say: 'Press Done.' },
        { choose: '#split', item: 'Words', say: 'Choose Split into ▸ Words.' },
    ]));
    const ring = page.locator('juel-ghost').locator('.ring');
    await expect(ring).toBeVisible();
    // The ring is round Done.
    const done = (await page.locator('#done').boundingBox())!;
    const r = (await ring.boundingBox())!;
    expect(r.x).toBeLessThanOrEqual(done.x);
    expect(r.x + r.width).toBeGreaterThanOrEqual(done.x + done.width);
    // A click elsewhere doesn't count.
    await page.locator('#field').click();
    await page.waitForTimeout(300);
    await expect(page.locator('juel-demo-bar')).toContainText('1 of 2');
    // The person presses Done: on to step 2.
    await page.locator('#done').click();
    await expect(page.locator('juel-demo-bar')).toContainText('2 of 2');
    await page.locator('#split .split-trigger').click();
    await page.locator('#split juel-menu-item[value=words]').click();
    await expect.poll(async () => (await ends(page)).length).toBe(1);
    expect((await ends(page))[0]).toMatchObject({ result: 'finished' });
    await expect(page.locator('#chosen')).toHaveText('words');
});

test('coach mode: a drag of a draggable row (HTML drag-and-drop) counts when the person drops it', async ({ page }) => {
    // The browser's own drag sends pointercancel, never pointerup: coach must see the drag end instead.
    await open(page);
    await page.evaluate(() => (window as any).juel.demo.coach([
        { drag: '#rows li:nth-child(3)', to: '#rows li:nth-child(1)', say: 'Drag a row to the top of the list.' },
        { say: 'Well done.' },
    ]));
    await expect(page.locator('juel-ghost').locator('.ring')).toBeVisible();
    await expect(page.locator('juel-demo-bar')).toContainText('1 of 2');
    await page.locator('#rows').scrollIntoViewIfNeeded();
    const from = (await page.locator('#rows li:nth-child(3)').boundingBox())!;
    const to = (await page.locator('#rows li:nth-child(1)').boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height * 0.3, { steps: 10 });
    await page.mouse.up();
    await expect(page.locator('#rows')).toHaveAttribute('data-order', 'cab');
    await expect(page.locator('juel-demo-bar')).toContainText('2 of 2');
});

test('coach mode: Show me plays the step with the hand, then goes on', async ({ page }) => {
    await open(page);
    await page.evaluate(() => (window as any).juel.demo.coach([{ click: '#done', say: 'Press Done.' }, { say: 'Well done.' }], { speed: 4 }));
    await page.locator('juel-demo-bar .show').click();
    await expect(page.locator('#done-count')).toHaveText('1');
    await expect(page.locator('juel-demo-bar')).toContainText('2 of 2');
    await page.locator('juel-demo-bar .next').click();
    await expect.poll(async () => (await ends(page)).length).toBe(1);
});

test('a sandboxed frame (opaque origin): the hand clicks and drags in it through its agent', async ({ page }) => {
    await open(page);
    // The frame's own juel.js has loaded and its agent is on.
    await page.frameLocator('#sandboxed').locator('#press').waitFor();
    await page.waitForTimeout(500);
    await page.evaluate(() => (window as any).juel.demo.play([
        { click: '#sandboxed >>> #press', say: 'Press the button in the frame.' },
        { dblclick: { frame: document.getElementById('sandboxed'), selector: '#press' } },
        { drag: '#sandboxed >>> #knob', to: { dx: 60, dy: 0 } },
    ], { speed: 4 }));
    await expect.poll(async () => (await ends(page)).length, { timeout: 20_000 }).toBe(1);
    expect((await ends(page))[0]).toMatchObject({ result: 'finished' });
    expect(await page.evaluate(() => (window as any).sandbox.presses)).toBe(3);
    const moved = await page.evaluate(() => (window as any).sandbox.moved);
    expect(moved).toBeGreaterThanOrEqual(56);
    expect(moved).toBeLessThanOrEqual(64);
});

test('coach mode in a sandboxed frame: the agent says when the person clicks the target', async ({ page }) => {
    await open(page);
    await page.frameLocator('#sandboxed').locator('#press').waitFor();
    await page.waitForTimeout(500);
    await page.evaluate(() => (window as any).juel.demo.coach([{ click: '#sandboxed >>> #press', say: 'Press it.' }]));
    await expect(page.locator('juel-ghost').locator('.ring')).toBeVisible();
    await page.frameLocator('#sandboxed').locator('#press').click();
    await expect.poll(async () => (await ends(page)).length).toBe(1);
    expect((await ends(page))[0]).toMatchObject({ result: 'finished' });
});

test('coach mode: a target below a sandboxed frame\'s fold is scrolled into sight once, so the person can press it', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
        const frame = document.createElement('iframe');
        frame.id = 'tall';
        frame.setAttribute('sandbox', 'allow-scripts');
        frame.style.cssText = 'position: fixed; left: 20px; top: 10px; width: 300px; height: 160px; background: white; z-index: 10;';
        frame.srcdoc = "<!doctype html><html style='scroll-behavior: smooth'><head><script src='../../dist/juel.js'><\/script></head><body><div style='height: 1500px'></div>"
            + "<button id='far'>Far down</button><div style='height: 900px'></div><script>juel.demo.agent();<\/script></body></html>";
        document.body.appendChild(frame);
    });
    const far = page.frameLocator('#tall').locator('#far');
    await far.waitFor();
    await page.waitForTimeout(500);
    await page.evaluate(() => (window as any).juel.demo.coach([{ dblclick: { frame: document.getElementById('tall'), selector: '#far' }, say: 'Press it twice.' }]));
    const ring = page.locator('juel-ghost').locator('.ring');
    await expect.poll(async () => { const b = await ring.boundingBox().catch(() => null); return !!b && b.y + b.height / 2 > 10 && b.y + b.height / 2 < 170; }).toBe(true);
    // Only once: she can scroll away herself, and it stays where she put it.
    await page.mouse.move(150, 60);
    await page.mouse.wheel(0, -900);
    await page.waitForTimeout(1200);
    const away = (await ring.boundingBox())!;
    expect(away.y).toBeGreaterThan(170);
    await page.mouse.wheel(0, 900);
    await page.waitForTimeout(1200);
    const box = (await ring.boundingBox())!;
    await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(async () => (await ends(page)).length).toBe(1);
    expect((await ends(page))[0]).toMatchObject({ result: 'finished' });
});

test('a target below a scrolling box\'s fold (still in the window) is scrolled into view before the click', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
        const box = document.createElement('div');
        box.id = 'fold-box';
        box.style.cssText = 'position: fixed; top: 10px; left: 10px; width: 200px; height: 80px; overflow: auto; background: #eee; z-index: 5';
        box.innerHTML = '<div style="height: 120px"></div><button id="fold-target">Below the fold</button><div style="height: 40px"></div>';
        document.body.append(box);
        (window as any).foldClicks = 0;
        box.querySelector('#fold-target')!.addEventListener('click', () => (window as any).foldClicks++);
    });
    // The button is inside the window (top ~130 px) but under the box's fold (the box ends at 90 px).
    await page.evaluate(() => (window as any).juel.demo.play([{ click: '#fold-target', timeout: 2000 }], { speed: 8 }));
    await expect.poll(async () => (await ends(page)).length, { timeout: 15_000 }).toBe(1);
    expect((await ends(page))[0]).toMatchObject({ result: 'finished' });
    expect(await page.evaluate(() => (window as any).foldClicks)).toBe(1);
    expect(await page.evaluate(() => document.getElementById('fold-box')!.scrollTop)).toBeGreaterThan(0);
});

test('where a page scrolls smoothly, the hand waits for no animation: the click lands on the target', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
        const box = document.createElement('div');
        box.id = 'smooth-box';
        box.style.cssText = 'position: fixed; left: 20px; top: 10px; width: 260px; height: 120px; overflow-y: auto; scroll-behavior: smooth; background: white; z-index: 10;';
        box.innerHTML = '<div style="height: 3000px"></div><button id="smooth-target">Far down</button><div style="height: 400px"></div>';
        document.body.appendChild(box);
        (window as any).smoothClicks = 0;
        box.querySelector('#smooth-target')!.addEventListener('click', () => (window as any).smoothClicks++);
    });
    await page.evaluate(() => (window as any).juel.demo.play([{ click: '#smooth-target', timeout: 2000 }], { speed: 8 }));
    await expect.poll(async () => (await ends(page)).length, { timeout: 15_000 }).toBe(1);
    expect((await ends(page))[0]).toMatchObject({ result: 'finished' });
    expect(await page.evaluate(() => (window as any).smoothClicks)).toBe(1);
});

test('coach mode: a target below a scrolling box\'s fold is scrolled into sight, so the person can click it', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
        const box = document.createElement('div');
        box.id = 'fold-box';
        box.style.cssText = 'position: fixed; top: 10px; left: 10px; width: 200px; height: 80px; overflow: auto; background: #eee; z-index: 5';
        box.innerHTML = '<div style="height: 120px"></div><button id="fold-target">Below the fold</button><div style="height: 40px"></div>';
        document.body.append(box);
    });
    // The button is inside the window (top ~130 px) but under the box's fold (the box ends at 90 px).
    await page.evaluate(() => (window as any).juel.demo.coach([{ click: '#fold-target', say: 'Press it.' }, { say: 'Well done.' }]));
    await expect(page.locator('juel-ghost').locator('.ring')).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.getElementById('fold-box')!.scrollTop)).toBeGreaterThan(0);
    // What's under the button's middle is the button itself now, so a real click there reaches it.
    const hit = await page.evaluate(() => {
        const r = document.getElementById('fold-target')!.getBoundingClientRect();
        return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.id;
    });
    expect(hit).toBe('fold-target');
    const b = (await page.locator('#fold-target').boundingBox())!;
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await expect(page.locator('juel-demo-bar')).toContainText('2 of 2');
});

test('coach mode: a ring under the bar\'s place at the bottom moves the bar to the top, so the person can click it', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
        const b = document.createElement('button');
        b.id = 'foot-target';
        b.textContent = 'In the footer';
        b.style.cssText = 'position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%); z-index: 5';
        document.body.append(b);
    });
    await page.evaluate(() => (window as any).juel.demo.coach([{ click: '#foot-target', say: 'Press it.' }, { say: 'Well done.' }]));
    await expect(page.locator('juel-ghost').locator('.ring')).toBeVisible();
    await expect(page.locator('juel-demo-bar')).toHaveAttribute('top', '');
    const hit = await page.evaluate(() => {
        const r = document.getElementById('foot-target')!.getBoundingClientRect();
        return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.id;
    });
    expect(hit).toBe('foot-target');
    const b = (await page.locator('#foot-target').boundingBox())!;
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await expect(page.locator('juel-demo-bar')).toContainText('2 of 2');
    // A reading step has no ring: the bar goes back to the bottom.
    await expect(page.locator('juel-demo-bar')).not.toHaveAttribute('top', '');
});

test('coach mode: a drag on a same-origin frame counts when the person drags in it (her pointer is in the frame\'s window)', async ({ page }) => {
    await open(page);
    await page.evaluate(() => (window as any).juel.demo.coach([
        { drag: '#slide', at: { x: 0.2, y: 0.85 }, to: { dx: 80, dy: 0 }, say: 'Drag in the slide.' },
        { say: 'Well done.' },
    ]));
    await expect(page.locator('juel-demo-bar')).toContainText('1 of 2');
    await page.locator('#slide').scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    const box = (await page.locator('#slide').boundingBox())!;
    const x = box.x + box.width * 0.2, y = box.y + box.height * 0.85;
    // A click (no movement) isn't a drag.
    await page.mouse.click(x, y);
    await page.waitForTimeout(300);
    await expect(page.locator('juel-demo-bar')).toContainText('1 of 2');
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 80, y, { steps: 10 });
    await page.mouse.up();
    await expect(page.locator('juel-demo-bar')).toContainText('2 of 2');
});

test('coach mode: a key step "?" counts when the person presses it with Shift held, as a keyboard sends it', async ({ page }) => {
    await open(page);
    await page.evaluate(() => (window as any).juel.demo.coach([{ key: '?', say: 'Press ?' }, { say: 'Well done.' }]));
    await expect(page.locator('juel-demo-bar')).toContainText('1 of 2');
    // Another key doesn't count; nor does "/" with Shift up.
    await page.keyboard.press('/');
    await page.waitForTimeout(300);
    await expect(page.locator('juel-demo-bar')).toContainText('1 of 2');
    await page.keyboard.down('Shift');
    await page.keyboard.press('?');
    await page.keyboard.up('Shift');
    await expect(page.locator('juel-demo-bar')).toContainText('2 of 2');
});

test('a drag whose captured handle is re-rendered mid-drag still releases at the window (a drag cover comes off)', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
        const w = window as any;
        w.capUps = 0;
        const make = () => {
            const b = document.createElement('button');
            b.id = 'cap-btn';
            b.textContent = 'Handle';
            b.style.cssText = 'position: fixed; top: 200px; left: 300px; z-index: 5';
            b.addEventListener('pointerdown', (e: PointerEvent) => {
                b.setPointerCapture(e.pointerId);
                // As juel's trackDrag: a window listener waits for the release; the handle is replaced on the first move.
                const up = (u: PointerEvent) => { if (u.pointerId !== e.pointerId) return; window.removeEventListener('pointerup', up, true); w.capUps++; };
                window.addEventListener('pointerup', up, true);
                b.addEventListener('pointermove', () => { if (b.isConnected) { b.remove(); document.body.append(make()); } }, { once: true });
            });
            return b;
        };
        document.body.append(make());
    });
    await page.evaluate(() => (window as any).juel.demo.play([{ drag: '#cap-btn', to: { dx: 0, dy: 40 }, timeout: 2000 }], { speed: 8 }));
    await expect.poll(async () => (await ends(page)).length, { timeout: 15_000 }).toBe(1);
    expect((await ends(page))[0]).toMatchObject({ result: 'finished' });
    expect(await page.evaluate(() => (window as any).capUps)).toBe(1);
});

test('coach mode: while a modal dialog is open the bar\'s buttons still take clicks (it moves into the dialog)', async ({ page }) => {
    // A modal dialog makes everything outside it inert, a popover shown after it too: Next would show but not press.
    await open(page);
    await page.evaluate(() => {
        const host = document.createElement('div');
        host.id = 'dlg-host';
        document.body.append(host);
        const root = host.attachShadow({ mode: 'open' });
        root.innerHTML = '<dialog><p>A dialog</p></dialog>';
        const open = document.createElement('button');
        open.id = 'open-dlg';
        open.textContent = 'Open the dialog';
        open.addEventListener('click', () => root.querySelector('dialog')!.showModal());
        document.body.prepend(open);
    });
    await page.evaluate(() => (window as any).juel.demo.coach([
        { click: '#open-dlg', say: 'Open the dialog.' },
        { say: 'Read the dialog.' },
        { say: 'Well done.' },
        { say: 'One more.' },
    ]));
    await page.locator('#open-dlg').click();
    await expect(page.locator('juel-demo-bar')).toContainText('2 of 4');
    await page.locator('juel-demo-bar .next').click({ timeout: 5000 });
    await expect(page.locator('juel-demo-bar')).toContainText('3 of 4');
    // The dialog closes: the bar goes back to the body and still works.
    await page.evaluate(() => document.getElementById('dlg-host')!.shadowRoot!.querySelector('dialog')!.close());
    await expect.poll(() => page.evaluate(() => document.querySelector('juel-demo-bar')?.parentElement === document.body)).toBe(true);
    // A dialog opened again, then taken out of the page with the bar in it (no close event): the bar comes back.
    await page.evaluate(() => document.getElementById('dlg-host')!.shadowRoot!.querySelector('dialog')!.showModal());
    await expect.poll(() => page.evaluate(() => document.querySelector('juel-demo-bar')?.parentElement !== document.body)).toBe(true);
    await page.evaluate(() => document.getElementById('dlg-host')!.remove());
    await expect.poll(() => page.evaluate(() => document.querySelector('juel-demo-bar')?.parentElement === document.body)).toBe(true);
    await page.locator('juel-demo-bar .next').click({ timeout: 5000 });
    await expect(page.locator('juel-demo-bar')).toContainText('4 of 4');
    await page.locator('juel-demo-bar .next').click({ timeout: 5000 });
    await expect.poll(async () => (await ends(page)).length).toBe(1);
    expect((await ends(page))[0]).toMatchObject({ result: 'finished' });
});

test('choose reaches an item far down the submenu of a menu\'s last item, whose submenu shuts when the hand leaves it', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
        const menu = document.createElement('juel-menu');
        menu.id = 'last';
        menu.setAttribute('trigger', 'click');
        menu.style.cssText = 'position: fixed; left: 40px; top: 20px; z-index: 5';
        menu.innerHTML = '<juel-button slot="trigger" label="Insert"></juel-button><juel-menu-item value="slide" label="Slide"></juel-menu-item>'
            + '<juel-menu-item label="Scene ▸">' + ['Basic', 'Beach', 'Garden', 'Classroom', 'Forest', 'Photo'].map(n => `<juel-menu-item value="${n}" label="${n}"></juel-menu-item>`).join('') + '</juel-menu-item>';
        document.body.append(menu);
        menu.addEventListener('menu-select', (e: any) => menu.dataset.chosen = e.detail.value);
    });
    // At its own speed, the hand is on the way for long enough to be seen leaving.
    await page.evaluate(() => (window as any).juel.demo.play([{ choose: '#last', item: ['Scene', 'Photo'] }], { speed: 1 }));
    await expect.poll(async () => (await ends(page)).length, { timeout: 20_000 }).toBe(1);
    expect((await ends(page))[0]).toMatchObject({ result: 'finished' });
    await expect(page.locator('#last')).toHaveAttribute('data-chosen', 'Photo');
});

test('on a phone, a target below the fold of a modal\'s scrolling body is scrolled into sight, and the bar gets out of its way', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    const got = await page.evaluate(async () => {
        // Slotted into the modal: what cuts it off is the modal's own body, in its shadow root.
        document.body.insertAdjacentHTML('beforeend', `<juel-modal id="m" label="Choose"><div style="flex: none"><div style="height: 900px"></div>
            <button id="low" style="display: block; height: 40px">Low</button><div style="height: 300px"></div></div><juel-button slot="buttons" label="OK"></juel-button></juel-modal>`);
        const modal = document.getElementById('m') as any, low = document.getElementById('low')!;
        await customElements.whenDefined('juel-modal');
        modal.open();
        await new Promise(r => setTimeout(r, 500));
        // The button half under the modal's footer, still inside the window.
        const body = modal.shadowRoot.querySelector('.content') as HTMLElement;
        body.scrollTop += low.getBoundingClientRect().top + 15 - body.getBoundingClientRect().bottom;
        let clicked = false, over = '';
        low.addEventListener('pointerdown', () => {
            const r = low.getBoundingClientRect();
            const b = (modal.shadowRoot.querySelector('juel-demo-bar') ?? document.querySelector('juel-demo-bar')).getBoundingClientRect();
            over = r.top + r.height / 2 > b.top && r.top + r.height / 2 < b.bottom ? 'under the bar' : 'clear';
        });
        low.addEventListener('click', () => clicked = true);
        const end = await (window as any).juel.demo.play([{ click: '#low', say: 'Press the low one.' }], { speed: 4 }).finished;
        return { result: end.result, clicked, over };
    });
    expect(got).toEqual({ result: 'finished', clicked: true, over: 'clear' });
});
