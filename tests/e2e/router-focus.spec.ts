// juel-router focuses the view it navigates to, making it focusable with tabindex="-1". A shadow host with a
// negative tabindex takes its whole shadow tree out of the Tab order, so once the focus had left such a view (Tab
// past its last control, to the browser's own bar) Tab never got back into it (the Jollify app's report, website,
// layout and VR editors). The router now takes its tabindex off again once the focus moves on from the view.
import { expect, test } from '@playwright/test';

test('after a navigation, Tab still gets back into a shadow-root view once the focus has left it', async ({ page }) => {
    await page.goto('examples/Menus/Menu/context-menu.html');
    await page.waitForFunction(() => (window as any).exampleReady);
    await page.evaluate(async () => {
        for (const name of ['x-first', 'x-second']) {
            customElements.define(name, class extends HTMLElement {
                constructor() {
                    super();
                    this.attachShadow({ mode: 'open' }).innerHTML = '<button>One</button><button>Two</button><button>Three</button>';
                }
            });
        }
        document.body.replaceChildren();
        const router = document.createElement('juel-router') as any;
        router.mode = 'memory';
        router.routes = [{ path: '/', element: 'x-first' }, { path: '/second', element: 'x-second' }];
        document.body.append(router);
        await router.updateComplete;
        await router.navigate('/second');
    });
    const focused = () => page.evaluate(() => {
        let a = document.activeElement;
        while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
        return a === document.body || !a ? 'body' : a.tagName.toLowerCase() + (a.textContent ? ' ' + a.textContent : '');
    });
    await expect.poll(focused).toBe('x-second');
    expect(await page.evaluate(() => document.querySelector('x-second')!.getAttribute('tabindex'))).toBe('-1');

    const walk: string[] = [];
    // Twenty presses: headless Chrome on CI sometimes stops up to seven times outside the page before coming back
    // (juel #113's runs, 2026-12-12), and the walk must still reach One, Two and Three after that.
    for (let i = 0; i < 20; i++) {
        await page.keyboard.press('Tab');
        walk.push(await focused());
    }
    // Into the view, out of the page after Three (one to four stops outside it, by browser), and back in at One.
    expect(walk.slice(0, 4)).toEqual(['button One', 'button Two', 'button Three', 'body']);
    const back = walk.indexOf('button One', 4);
    expect(back, walk.join(' | ')).toBeGreaterThan(3);
    expect(walk.slice(4, back).every(f => f === 'body')).toBe(true);
    expect(walk.slice(back, back + 3)).toEqual(['button One', 'button Two', 'button Three']);
    expect(await page.evaluate(() => document.querySelector('x-second')!.hasAttribute('tabindex'))).toBe(false);
});

// Taking the tabindex off while the focus is in a frame inside the view took the focus out of the frame: in the
// Jollify app, a first double-click on a report's page started typing in a list point and lost it at once.
test('the first click into a frame inside the view keeps the focus there', async ({ page }) => {
    await page.goto('examples/Menus/Menu/context-menu.html');
    await page.waitForFunction(() => (window as any).exampleReady);
    await page.evaluate(async () => {
        customElements.define('x-framed', class extends HTMLElement {
            constructor() {
                super();
                this.attachShadow({ mode: 'open' }).innerHTML = '<button>Before</button><iframe srcdoc="<p contenteditable>Words</p>"></iframe>';
            }
        });
        customElements.define('x-start', class extends HTMLElement {});
        document.body.replaceChildren();
        const router = document.createElement('juel-router') as any;
        router.mode = 'memory';
        router.routes = [{ path: '/', element: 'x-start' }, { path: '/framed', element: 'x-framed' }];
        const outside = document.createElement('button');
        outside.id = 'outside';
        outside.textContent = 'Outside';
        document.body.append(outside, router);
        await router.updateComplete;
        await router.navigate('/framed');
    });
    const host = () => page.evaluate(() => document.querySelector('x-framed')!.getAttribute('tabindex'));
    await expect.poll(host).toBe('-1');
    const frame = page.frameLocator('x-framed iframe');
    await frame.locator('p').click();
    await page.waitForTimeout(200);
    const inFrame = page.frames().find(f => f !== page.mainFrame())!;
    expect(await inFrame.evaluate(() => document.activeElement?.tagName)).toBe('P');
    expect(await inFrame.evaluate(() => document.hasFocus())).toBe(true);
    // Out of the frame and out of the view (as Tab past its last control): now it goes, so Tab gets back in.
    await page.locator('#outside').click();
    await expect.poll(host).toBe(null);
});

// Taking the tabindex off while the focus was on a typing box inside the view's shadow root threw the focus out to
// the page: in the Jollify app, the first click in a website's Writer after an edit on the page lost the typing
// (rounds W1.1). The tabindex now waits until the focus is outside the view.
test('the first click into a typing box inside the view keeps the focus there', async ({ page }) => {
    await page.goto('examples/Menus/Menu/context-menu.html');
    await page.waitForFunction(() => (window as any).exampleReady);
    await page.evaluate(async () => {
        customElements.define('x-typing', class extends HTMLElement {
            constructor() {
                super();
                this.attachShadow({ mode: 'open' }).innerHTML = '<iframe srcdoc="<p contenteditable>Page</p>"></iframe><div contenteditable="true" style="min-height:40px">Words</div>';
            }
        });
        customElements.define('x-blank', class extends HTMLElement {});
        document.body.replaceChildren();
        const router = document.createElement('juel-router') as any;
        router.mode = 'memory';
        router.routes = [{ path: '/', element: 'x-blank' }, { path: '/typing', element: 'x-typing' }];
        const outside = document.createElement('button');
        outside.id = 'outside';
        outside.textContent = 'Outside';
        document.body.append(outside, router);
        await router.updateComplete;
        await router.navigate('/typing');
    });
    const host = () => page.evaluate(() => document.querySelector('x-typing')!.getAttribute('tabindex'));
    await expect.poll(host).toBe('-1');
    // As in the app: an edit in the page's frame first (the tabindex waits), then the focus leaves the frame for
    // the page's body, and only then the click in the typing box.
    await page.frameLocator('x-typing iframe').locator('p').click();
    await page.waitForTimeout(100);
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await page.waitForTimeout(100);
    expect(await host()).toBe('-1');
    await page.locator('x-typing div').click();
    await page.waitForTimeout(200);
    const deep = () => page.evaluate(() => {
        let a = document.activeElement;
        while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
        return a?.tagName ?? null;
    });
    expect(await deep()).toBe('DIV');
    await page.keyboard.type(' typed');
    expect(await page.evaluate(() => document.querySelector('x-typing')!.shadowRoot!.querySelector('div')!.textContent)).toContain('typed');
    // Out of the view: now it goes, so Tab gets back in.
    await page.locator('#outside').click();
    await expect.poll(host).toBe(null);
});

test('a tabindex the view set itself is left alone', async ({ page }) => {
    await page.goto('examples/Menus/Menu/context-menu.html');
    await page.waitForFunction(() => (window as any).exampleReady);
    await page.evaluate(async () => {
        customElements.define('x-own', class extends HTMLElement {
            constructor() {
                super();
                this.attachShadow({ mode: 'open' }).innerHTML = '<button>One</button>';
            }
            connectedCallback() { this.setAttribute('tabindex', '0'); }
        });
        customElements.define('x-home', class extends HTMLElement {});
        document.body.replaceChildren();
        const router = document.createElement('juel-router') as any;
        router.mode = 'memory';
        router.routes = [{ path: '/', element: 'x-home' }, { path: '/own', element: 'x-own' }];
        document.body.append(router);
        await router.updateComplete;
        await router.navigate('/own');
    });
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.waitForTimeout(50);
    expect(await page.evaluate(() => document.querySelector('x-own')!.getAttribute('tabindex'))).toBe('0');
});
