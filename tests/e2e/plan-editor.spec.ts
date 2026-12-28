// juel-plan-editor, on examples/Editors/PlanEditor/plan-editor.html (grid 20).
import { expect, test, type Page } from '@playwright/test';

const open = async (page: Page) => {
    await page.goto('examples/Editors/PlanEditor/plan-editor.html');
    await page.waitForFunction(() => (window as any).exampleReady);
};
/** The centre of an item on screen. */
const centre = (page: Page, id: string) => page.evaluate(id => {
    const r = document.getElementById('plan')!.shadowRoot!.getElementById(id)!.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}, id);
const attr = (page: Page, id: string, name: string) => page.evaluate(([id, name]) =>
    document.getElementById('plan')!.shadowRoot!.getElementById(id)?.getAttribute(name) ?? null, [id, name]);
const selection = (page: Page) => page.evaluate(() => (document.getElementById('plan') as any).selection as string[]);

test('plan editor: the plan renders, with the other storey faint and unpickable', async ({ page }) => {
    await open(page);
    expect(await attr(page, 'hall', 'data-label')).toBe('Entrance Hall');
    const opacity = (level: string) => page.evaluate(level => getComputedStyle(document.getElementById('plan')!.shadowRoot!.querySelector(`.doc > g[data-level="${level}"]`)!).opacity, level);
    expect(await opacity('1')).toBe('0.22');
    expect(await opacity('0')).toBe('1');
    // Ids were added where missing (the ground slab, the label).
    const svg: string = await page.evaluate(() => (document.getElementById('plan') as any).svg);
    expect(svg).toMatch(/<rect data-fixture="ground"[^>]* id="p1"/);
    // A click where the faint mezzanine is picks what's under it on the ground floor, never the mezzanine.
    const m = await centre(page, 'mezzanine');
    await page.mouse.click(m.x, m.y);
    expect(await selection(page)).not.toContain('mezzanine');
});

test('plan editor: click selects, Shift adds, Escape clears', async ({ page }) => {
    await open(page);
    const hall = await centre(page, 'hall');
    await page.mouse.click(hall.x, hall.y);
    await expect(page.locator('#log')).toHaveText('selected: hall');
    const gallery = await centre(page, 'gallery');
    await page.keyboard.down('Shift');
    await page.mouse.click(gallery.x, gallery.y);
    await page.keyboard.up('Shift');
    expect(await selection(page)).toEqual(['hall', 'gallery']);
    await page.keyboard.press('Escape');
    expect(await selection(page)).toEqual([]);
});

test('plan editor: a drag moves the selection on the grid; arrows nudge; one undo step each', async ({ page }) => {
    await open(page);
    const hall = await centre(page, 'hall');
    // How many screen px is one plan unit at this zoom?
    const scale = await page.evaluate(() => { const v = document.getElementById('plan')!.shadowRoot!.querySelector('svg.view') as SVGSVGElement; return v.getScreenCTM()!.a; });
    await page.mouse.move(hall.x, hall.y);
    await page.mouse.down();
    await page.mouse.move(hall.x + 30 * scale, hall.y + 9 * scale, { steps: 5 });
    await page.mouse.move(hall.x + 41 * scale, hall.y + 12 * scale, { steps: 5 });
    await page.mouse.up();
    await expect(page.locator('#log')).toHaveText('changed (move)');
    expect([await attr(page, 'hall', 'x'), await attr(page, 'hall', 'y')]).toEqual(['100', '80']);   // 60+40, 60+20 (snapped)
    await page.keyboard.press('ArrowRight');
    expect(await attr(page, 'hall', 'x')).toBe('120');
    await page.keyboard.press('Shift+ArrowUp');
    expect(await attr(page, 'hall', 'y')).toBe('-120');
    const plan = page.locator('#plan');
    await page.keyboard.press('Control+z');
    expect(await attr(page, 'hall', 'y')).toBe('80');
    await page.keyboard.press('Control+z');
    expect(await attr(page, 'hall', 'x')).toBe('100');
    await page.keyboard.press('Control+z');
    expect([await attr(page, 'hall', 'x'), await attr(page, 'hall', 'y')]).toEqual(['60', '60']);
    expect(await plan.evaluate((p: any) => p.canUndo)).toBe(false);
    await page.keyboard.press('Control+y');
    expect(await attr(page, 'hall', 'x')).toBe('100');
});

test('plan editor: Delete removes the selection; undo brings it back', async ({ page }) => {
    await open(page);
    const wall = await centre(page, 'partition');
    await page.mouse.click(wall.x, wall.y);
    await page.keyboard.press('Delete');
    expect(await attr(page, 'partition', 'data-fixture')).toBeNull();
    expect(await page.evaluate(() => (window as any).lastPlan.includes('partition'))).toBe(false);
    await page.keyboard.press('Control+z');
    expect(await attr(page, 'partition', 'data-fixture')).toBe('wall');
});

test('plan editor: a box on empty space selects what it touches, on the storey shown', async ({ page }) => {
    await open(page);
    const box = await page.evaluate(() => {
        const sr = document.getElementById('plan')!.shadowRoot!;
        const a = sr.getElementById('partition')!.getBoundingClientRect(), b = sr.getElementById('stairs')!.getBoundingClientRect();
        const view = sr.querySelector('svg.view')!.getBoundingClientRect();
        return { view, a, b };
    });
    // From the plan's empty top-left margin to the partition, level with the stairs: hall, gallery, partition, stairs and the slab.
    await page.mouse.move(box.view.x + 4, box.view.y + 4);
    await page.mouse.down();
    await page.mouse.move(box.a.x + 2, box.b.y + box.b.height / 2, { steps: 8 });
    await page.mouse.up();
    const ids = await selection(page);
    expect(ids).toEqual(expect.arrayContaining(['hall', 'gallery', 'partition', 'stairs']));
    expect(ids).not.toContain('mezzanine');
});

test('plan editor: the first floor shows and picks its own items', async ({ page }) => {
    await open(page);
    await page.locator('#levels juel-button[data-value="1"]').click();
    const m = await centre(page, 'mezzanine');
    await page.mouse.click(m.x, m.y);
    expect(await selection(page)).toEqual(['mezzanine']);
    // A polygon moves by its points.
    await page.keyboard.press('ArrowDown');
    expect(await attr(page, 'mezzanine', 'points')).toBe('60,80 260,80 260,220 160,280 60,280');
});

test('plan editor: setAttributes is one undoable change; the wheel zooms', async ({ page }) => {
    await open(page);
    await page.evaluate(() => (document.getElementById('plan') as any).setAttributes(['hall'], { 'data-label': 'Foyer', 'data-roof': 'glass', fill: null }));
    expect(await attr(page, 'hall', 'data-label')).toBe('Foyer');
    expect(await attr(page, 'hall', 'fill')).toBeNull();
    await page.evaluate(() => (document.getElementById('plan') as any).undo());
    expect(await attr(page, 'hall', 'data-label')).toBe('Entrance Hall');
    const viewBox = () => page.evaluate(() => document.getElementById('plan')!.shadowRoot!.querySelector('svg.view')!.getAttribute('viewBox')!.split(' ').map(Number));
    const before = await viewBox();
    const hall = await centre(page, 'hall');
    await page.mouse.move(hall.x, hall.y);
    await page.mouse.wheel(0, -300);
    const after = await viewBox();
    expect(after[2]).toBeLessThan(before[2]);
});

// --- drawing (L2) ---

/** A point in plan units on screen. */
const at = (page: Page, x: number, y: number) => page.evaluate(([x, y]) => {
    const g = document.getElementById('plan')!.shadowRoot!.querySelector('g.doc') as SVGGElement;
    const p = new DOMPoint(x, y).matrixTransform(g.getScreenCTM()!);
    return { x: p.x, y: p.y };
}, [x, y]);
const tool = (page: Page, name: string) => page.locator(`#tools juel-button[data-value="${name}"]`).click();
const lastShape = (page: Page) => page.evaluate(() => {
    const p = document.getElementById('plan') as any;
    const id = p.selection[0];
    const el = p.shadowRoot.getElementById(id);
    return { id, tag: el?.localName, parent: el?.parentElement?.getAttribute('data-level') ?? null, attrs: p.itemAttributes(id) };
});
const drag = async (page: Page, from: { x: number; y: number }, to: { x: number; y: number }) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up();
};

test('drawing: a rect by dragging, on the grid, with newAttributes, in the storey\'s group', async ({ page }) => {
    await open(page);
    await tool(page, 'rect');
    await drag(page, await at(page, 302, 398), await at(page, 383, 437));
    const s = await lastShape(page);
    expect(s.tag).toBe('rect');
    expect([s.attrs.x, s.attrs.y, s.attrs.width, s.attrs.height]).toEqual(['300', '400', '80', '40']);
    expect(s.attrs['data-fixture']).toBe('room');
    expect(s.parent).toBe('0');
    await expect(page.locator('#log')).toHaveText(`created rect: ${s.id}`);
    await page.keyboard.press('Control+z');
    expect(await page.evaluate(id => !!document.getElementById('plan')!.shadowRoot!.getElementById(id), s.id)).toBe(false);
});

test('drawing: a thin drag keeps its length, one grid step thick, not a square as a click makes', async ({ page }) => {
    await open(page);
    await tool(page, 'rect');
    // Along a line: the height snaps to nothing (grid 20).
    await drag(page, await at(page, 302, 398), await at(page, 383, 403));
    const s = await lastShape(page);
    expect([s.attrs.x, s.attrs.y, s.attrs.width, s.attrs.height]).toEqual(['300', '400', '80', '20']);
    // Up the page, on one x: as long as the drag, one step wide.
    await tool(page, 'rect');
    await drag(page, await at(page, 498, 398), await at(page, 503, 322));
    const t = await lastShape(page);
    expect([t.attrs.x, t.attrs.y, t.attrs.width, t.attrs.height]).toEqual(['500', '320', '20', '80']);
});

test('drawing: a point snaps to a corner nearby before the grid', async ({ page }) => {
    await open(page);
    await tool(page, 'rect');
    // The partition's corner is at (388, 140), off the 20 grid.
    await drag(page, await at(page, 389, 141), await at(page, 440, 200));
    const s = await lastShape(page);
    expect([s.attrs.x, s.attrs.y]).toEqual(['388', '140']);
});

test('drawing: a polygon by clicks, closed on its first point; Escape drops one', async ({ page }) => {
    await open(page);
    await tool(page, 'polygon');
    for (const [x, y] of [[300, 400], [360, 400], [360, 420]]) { const p = await at(page, x, y); await page.mouse.click(p.x, p.y); }
    const first = await at(page, 301, 401);
    await page.mouse.click(first.x, first.y);
    const s = await lastShape(page);
    expect(s.tag).toBe('polygon');
    expect(s.attrs.points).toBe('300,400 360,400 360,420');
    // Escape drops a polygon being drawn.
    for (const [x, y] of [[100, 400], [140, 400]]) { const p = await at(page, x, y); await page.mouse.click(p.x, p.y); }
    await page.keyboard.press('Escape');
    expect((await lastShape(page)).id).toBe(s.id);
});

test('drawing: a polyline ends with Enter; Backspace takes a point back; Shift keeps 45°', async ({ page }) => {
    await open(page);
    await tool(page, 'polyline');
    const a = await at(page, 100, 400); await page.mouse.click(a.x, a.y);
    const b = await at(page, 160, 413);
    await page.keyboard.down('Shift'); await page.mouse.click(b.x, b.y); await page.keyboard.up('Shift');
    const c = await at(page, 200, 300); await page.mouse.click(c.x, c.y);
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Enter');
    const s = await lastShape(page);
    expect(s.tag).toBe('polyline');
    expect(s.attrs.points).toBe('100,400 160,400');
});

test('drawing: a double-click finishes a polyline and a polygon, and two corners stay for the third', async ({ page }) => {
    await open(page);
    const press = async (x: number, y: number, times = 1) => {
        const p = await at(page, x, y);
        await (times === 2 ? page.mouse.dblclick(p.x, p.y) : page.mouse.click(p.x, p.y));
    };
    await tool(page, 'polyline');
    await press(100, 400);
    await press(160, 400, 2);
    const line = await lastShape(page);
    expect(line.tag).toBe('polyline');
    expect(line.attrs.points).toBe('100,400 160,400');
    await tool(page, 'polygon');
    // Well inside the plan: its bottom edge can be off the page where the fonts are taller.
    await press(300, 320);
    await press(360, 320, 2);
    expect((await lastShape(page)).id).toBe(line.id);
    await press(360, 360, 2);
    const shape = await lastShape(page);
    expect(shape.tag).toBe('polygon');
    expect(shape.attrs.points).toBe('300,320 360,320 360,360');
});

test('a line too thin to see on a big plan is drawn wide enough to see, and is picked from near it', async ({ page }) => {
    await open(page);
    await page.evaluate(() => { (document.getElementById('plan') as any).svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12000 8000"><rect id="site" x="0" y="0" width="12000" height="8000" fill="#eee"/>'
        + '<polyline id="wall" fill="none" stroke="#666" stroke-width="4" points="3000,3000 6000,3000"/></svg>'; });
    await page.waitForTimeout(300);
    const p = await at(page, 4500, 3000);
    const width = () => page.evaluate(() => { const el = document.getElementById('plan')!.shadowRoot!.getElementById('wall') as unknown as SVGGraphicsElement; return parseFloat(getComputedStyle(el).strokeWidth) * el.getScreenCTM()!.a; });
    expect(await width()).toBeCloseTo(1.5, 1);
    await page.mouse.click(p.x, p.y + 4);
    expect(await selection(page)).toEqual(['wall']);
    // Further off, it's what is under the pointer.
    await page.mouse.click(p.x, p.y + 12);
    expect(await selection(page)).toEqual(['site']);
    // Zoomed in, the line is its own width again; the plan itself never changed.
    await page.evaluate(() => (document.getElementById('plan') as any).zoom(40));
    await page.waitForTimeout(200);
    expect(await width()).toBeGreaterThan(3);
    expect(await attr(page, 'wall', 'stroke-width')).toBe('4');
    expect(await page.evaluate(() => (document.getElementById('plan') as any).svg)).not.toContain('px');
});

test('drawing: a circle by dragging its radius; a point by a click', async ({ page }) => {
    await open(page);
    await tool(page, 'circle');
    await drag(page, await at(page, 460, 400), await at(page, 500, 400));
    let s = await lastShape(page);
    expect([s.tag, s.attrs.cx, s.attrs.cy, s.attrs.r]).toEqual(['circle', '460', '400', '40']);
    await tool(page, 'point');
    const p = await at(page, 421, 99); await page.mouse.click(p.x, p.y);
    s = await lastShape(page);
    expect([s.tag, s.attrs.cx, s.attrs.cy, s.attrs.r]).toEqual(['circle', '420', '100', '5']);
});

test('drawing: an oval by dragging a corner to the opposite one, Shift for a round one', async ({ page }) => {
    await open(page);
    const drawn = () => page.evaluate(() => { const plan = document.getElementById('plan') as any, el = plan.shadowRoot.getElementById(plan.selection[0]), b = el.getBBox();
        return { tag: el.localName, points: el.getAttribute('points').trim().split(/\s+/).length, bulges: el.getAttribute('data-bulge')?.split(' ').length ?? 0, box: [b.x, b.y, b.width, b.height].map(Math.round) }; });
    await tool(page, 'oval');
    // Kept as curved sides where the app says so.
    await page.evaluate(() => { (document.getElementById('plan') as any).curvesBy = (_: unknown, kind: string) => kind === 'polygon' ? 'data-bulge' : undefined; });
    const from = await at(page, 300, 420), to = await at(page, 420, 480);
    await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 4 });
    // The oval shows as it's dragged out.
    expect(await page.evaluate(() => { const e = document.getElementById('plan')!.shadowRoot!.querySelector('ellipse.draft')!; return ['cx', 'cy', 'rx', 'ry'].map(n => e.getAttribute(n)); })).toEqual(['360', '450', '60', '30']);
    await page.mouse.up();
    const box = (d: { box: number[] }, want: number[]) => d.box.every((v, i) => Math.abs(v - want[i]) <= 1);
    let d = await drawn();
    expect([d.tag, d.points, d.bulges]).toEqual(['polygon', 8, 8]);
    // Its handles: eight corners and the middle of each side.
    await tool(page, 'select');
    expect(await page.evaluate(() => document.getElementById('plan')!.shadowRoot!.querySelectorAll('.curve-handle').length)).toBe(8);
    // Round with Shift, by the longer way it's dragged.
    await tool(page, 'oval');
    await page.keyboard.down('Shift');
    await drag(page, await at(page, 300, 420), await at(page, 360, 440));
    await page.keyboard.up('Shift');
    d = await drawn();
    expect(d.points).toBe(8);
    expect(await page.evaluate(() => { const plan = document.getElementById('plan') as any, p = plan.itemAttributes(plan.selection[0]).points.split(' ').map((q: string) => q.split(',').map(Number)), xs = p.map((q: number[]) => q[0]), ys = p.map((q: number[]) => q[1]); return [xs, ys].map(v => Math.round((Math.max(...v) - Math.min(...v)) / Math.cos(Math.PI / 8))); })).toEqual([60, 60]);
    // Without curves to keep them in, it's many short sides, and it still fills its box.
    await page.evaluate(() => { (document.getElementById('plan') as any).curvesBy = () => undefined; });
    await drag(page, await at(page, 300, 420), await at(page, 420, 480));
    d = await drawn();
    expect(d.bulges).toBe(0);
    expect(d.points).toBeGreaterThan(40);
    expect(box(d, [300, 420, 120, 60])).toBe(true);
    // One undo takes one oval.
    const shapes = () => page.evaluate(() => (document.getElementById('plan') as any).svg.match(/<polygon/g)?.length ?? 0);
    const n = await shapes();
    await page.evaluate(() => (document.getElementById('plan') as any).undo());
    expect(await shapes()).toBe(n - 1);
});

test('drawing: on the first floor, a new shape goes in that storey\'s group', async ({ page }) => {
    await open(page);
    await page.locator('#levels juel-button[data-value="1"]').click();
    await tool(page, 'rect');
    await drag(page, await at(page, 300, 300), await at(page, 340, 340));
    expect((await lastShape(page)).parent).toBe('1');
});

test('handles: a rect\'s corner resizes it; a polygon\'s point moves; double-click adds one, Alt+click removes one', async ({ page }) => {
    await open(page);
    const hall = await centre(page, 'hall');
    await page.mouse.click(hall.x, hall.y);
    // The hall's bottom-right corner (260, 380) out to (300, 400).
    await drag(page, await at(page, 260, 380), await at(page, 301, 399));
    expect([await attr(page, 'hall', 'width'), await attr(page, 'hall', 'height')]).toEqual(['240', '340']);
    await page.keyboard.press('Control+z');
    expect(await attr(page, 'hall', 'width')).toBe('200');

    await page.locator('#levels juel-button[data-value="1"]').click();
    const m = await centre(page, 'mezzanine');
    await page.mouse.click(m.x, m.y);
    await drag(page, await at(page, 60, 60), await at(page, 41, 39));
    expect(await attr(page, 'mezzanine', 'points')).toBe('40,40 260,60 260,200 160,260 60,260');
    // Double-click the top edge (from 40,40 to 260,60) at its middle.
    const mid = await at(page, 150, 50);
    await page.mouse.dblclick(mid.x, mid.y);
    expect((await attr(page, 'mezzanine', 'points'))!.split(' ')).toHaveLength(6);
    // Alt+click that new point removes it.
    const added = (await attr(page, 'mezzanine', 'points'))!.split(' ')[1].split(',').map(Number);
    const q = await at(page, added[0], added[1]);
    await page.keyboard.down('Alt'); await page.mouse.click(q.x, q.y); await page.keyboard.up('Alt');
    expect(await attr(page, 'mezzanine', 'points')).toBe('40,40 260,60 260,200 160,260 60,260');
});

test('setLevelAttributes names a storey (making its group if need be), one undo step', async ({ page }) => {
    await open(page);
    await page.evaluate(() => (document.getElementById('plan') as any).setLevelAttributes(2, { 'data-label': 'Roof terrace', 'data-height': '3' }));
    const svg: string = await page.evaluate(() => (document.getElementById('plan') as any).svg);
    expect(svg).toMatch(/<g data-fixture="level" data-level="1"[^>]*>[\s\S]*<\/g><g data-fixture="level" data-level="2" data-label="Roof terrace" data-height="3"\/>/);
    await page.evaluate(() => (document.getElementById('plan') as any).undo());
    expect(await page.evaluate(() => (document.getElementById('plan') as any).svg.includes('Roof terrace'))).toBe(false);
});

test('setPlanAttributes writes to the root, one undo step, and undo and redo bring it back', async ({ page }) => {
    await open(page);
    const root = () => page.evaluate(() => {
        const plan = document.getElementById('plan') as any;
        return { attr: plan.planAttributes['data-sky'] ?? null, svg: plan.svg.slice(0, plan.svg.indexOf('>')) };
    });
    await page.evaluate(() => (document.getElementById('plan') as any).setPlanAttributes({ 'data-sky': '#88bbee' }));
    expect((await root()).attr).toBe('#88bbee');
    expect((await root()).svg).toContain('data-sky="#88bbee"');
    await page.evaluate(() => (document.getElementById('plan') as any).undo());
    expect((await root()).attr).toBeNull();
    expect((await root()).svg).not.toContain('data-sky');
    await page.evaluate(() => (document.getElementById('plan') as any).redo());
    expect((await root()).attr).toBe('#88bbee');
    await page.evaluate(() => (document.getElementById('plan') as any).setPlanAttributes({ 'data-sky': null }));
    expect((await root()).svg).not.toContain('data-sky');
});

test('newAttributes: {id} in a value is the new shape\'s id', async ({ page }) => {
    await open(page);
    await page.evaluate(() => { (document.getElementById('plan') as any).newAttributes = { 'data-fixture': 'room', 'data-id': '{id}', title: 'room {id}' }; });
    await tool(page, 'rect');
    await drag(page, await at(page, 300, 400), await at(page, 340, 430));
    const s = await lastShape(page);
    expect(s.attrs['data-id']).toBe(s.id);
    expect(s.attrs.title).toBe(`room ${s.id}`);
    // The mouse is still over the new shape, and what's saved is the live SVG: the tooltip module keeps its hands off it.
    const svg: string = await page.evaluate(() => (document.getElementById('plan') as any).svg);
    expect(svg).toContain(`title="room ${s.id}"`);
    expect(svg).not.toContain('data-juel-tip');
});

test('marks: drawn over the plan in plan units, not part of svg and not pickable', async ({ page }) => {
    await open(page);
    const before: string = await page.evaluate(() => (document.getElementById('plan') as any).svg);
    await page.evaluate(async () => {
        const plan = document.getElementById('plan') as any;
        const hall = plan.shadowRoot.getElementById('hall');
        const b = hall.getBBox();
        plan.marks = `<circle class="mark" cx="${b.x + b.width / 2}" cy="${b.y + b.height / 2}" r="10" fill="red"/>`;
        await plan.updateComplete;
    });
    const mark = page.locator('#plan .overlay .marks circle.mark');
    await expect(mark).toHaveCount(1);
    // On screen where the hall is (plan units follow the view).
    const hall = await centre(page, 'hall');
    const box = (await mark.boundingBox())!;
    expect(Math.abs(box.x + box.width / 2 - hall.x)).toBeLessThan(2);
    expect(Math.abs(box.y + box.height / 2 - hall.y)).toBeLessThan(2);
    expect(await page.evaluate(() => (document.getElementById('plan') as any).svg)).toBe(before);
    // A click on the mark picks the hall under it.
    await page.mouse.click(hall.x, hall.y);
    expect(await selection(page)).toEqual(['hall']);
});

test('planStyle: styles shapes with no fill on screen only, not part of svg', async ({ page }) => {
    await open(page);
    const before: string = await page.evaluate(() => (document.getElementById('plan') as any).svg);
    const fill = (id: string) => page.evaluate(id => getComputedStyle(document.getElementById('plan')!.shadowRoot!.getElementById(id)!).fill, id);
    const hallBefore = await fill('hall');
    // A shape without a fill attribute takes it; one with a fill keeps its own.
    await page.evaluate(async () => {
        const plan = document.getElementById('plan') as any;
        plan.shadowRoot.getElementById('gallery').removeAttribute('fill');
        plan.planStyle = '[data-fixture="room"]:not([fill]) { fill: rgb(1, 2, 3); }';
        await plan.updateComplete;
    });
    expect(await fill('gallery')).toBe('rgb(1, 2, 3)');
    expect(await fill('hall')).toBe(hallBefore);
    expect(await page.evaluate(() => (document.getElementById('plan') as any).svg)).toBe(before);
});

test('plan editor: a ghost is drawn and dragged by one press, one undo takes it back', async ({ page }) => {
    await open(page);
    const plan = page.locator('#plan');
    const before: string = await plan.evaluate((p: any) => p.svg);
    // A ghost on the hall's centre (ghosts lie over the plan, so it's the ghost that's pressed).
    await plan.evaluate((p: any) => {
        const hall = p.shadowRoot.getElementById('hall');
        const b = hall.getBBox();
        p.ghosts = [{ id: 'auto-2', cx: b.x + b.width / 2, cy: b.y + b.height / 2, r: 20, label: '2', attributes: { 'data-fixture': 'platform', 'data-slide': 'b' } }];
        (window as any).drawn = [];
        p.addEventListener('ghost-drawn', (e: CustomEvent) => (window as any).drawn.push(e.detail));
    });
    const ghost = plan.locator('.ghost');
    await expect(ghost).toHaveCount(1);
    await expect(plan.locator('.ghost text')).toHaveText('2');
    const box = (await ghost.locator('circle').boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 5 });
    await page.mouse.move(x + 120, y, { steps: 5 });
    await page.mouse.up();

    const drawn = await page.evaluate(() => (window as any).drawn);
    expect(drawn).toHaveLength(1);
    expect(drawn[0].ghost).toBe('auto-2');
    const svg: string = await plan.evaluate((p: any) => p.svg);
    const circle = svg.match(/<circle data-fixture="platform" data-slide="b" cx="([-\d.]+)"[^>]*>/);
    expect(circle, 'the ghost is a real circle in the plan').not.toBeNull();
    const ghostX = (await plan.evaluate((p: any) => { const b = p.shadowRoot.getElementById('hall').getBBox(); return b.x + b.width / 2; }));
    expect(Number(circle![1])).toBeGreaterThan(ghostX + 1);   // dragged on, not left where it was
    expect(await selection(page)).toEqual([drawn[0].id]);
    await expect(ghost).toHaveCount(0);

    await plan.evaluate((p: any) => p.undo());
    expect(await plan.evaluate((p: any) => p.svg)).toBe(before);
});

test('addPolygon: a shape from outside, as if drawn: newAttributes, selected, one undo step', async ({ page }) => {
    await open(page);
    const result = await page.evaluate(() => {
        const plan = document.getElementById('plan') as any;
        const created: string[] = [];
        plan.addEventListener('shape-created', (e: CustomEvent<{ id: string }>) => created.push(e.detail.id));
        plan.newAttributes = { 'data-fixture': 'room', 'data-id': '{id}' };
        const id = plan.addPolygon([{ x: 100, y: 100 }, { x: 200, y: 100 }, { x: 150, y: 180 }]);
        const shape = plan.shadowRoot.getElementById(id);
        const seen = { id, tag: shape.localName, points: shape.getAttribute('points'), fixture: shape.getAttribute('data-fixture'), dataId: shape.getAttribute('data-id'), selected: plan.selection, created };
        plan.undo();
        return { ...seen, afterUndo: !!plan.shadowRoot.getElementById(id) };
    });
    expect(result.tag).toBe('polygon');
    expect(result.points).toBe('100,100 200,100 150,180');
    expect(result.fixture).toBe('room');
    expect(result.dataId).toBe(result.id);
    expect(result.selected).toEqual([result.id]);
    expect(result.created).toEqual([result.id]);
    expect(result.afterUndo).toBe(false);
});

// DOCUMENT-ROUNDS-FIXES-PLAN W10.6 (Kerry): touch zoom and pan. Real touches through Chrome's input protocol.
test('plan editor: two fingers pinch to zoom and pan, and undo what the first finger began', async ({ page }) => {
    await open(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    // A move is handled at the next frame (Chrome lines pointermove up with frames): wait two.
    const touch = async (type: 'touchStart' | 'touchMove' | 'touchEnd', points: [number, number][]) => {
        await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
        await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    };
    const viewBox = () => page.evaluate(() => document.getElementById('plan')!.shadowRoot!.querySelector('svg.view')!.getAttribute('viewBox')!.split(' ').map(Number));
    const planAt = (x: number, y: number) => page.evaluate(([x, y]) => (document.getElementById('plan') as any).toPlan(x, y) as { x: number; y: number }, [x, y]);
    const svg = () => page.evaluate(() => (document.getElementById('plan') as any).svg as string);
    const text = await svg(), box = await viewBox(), hallX = await attr(page, 'hall', 'x');
    const h = await centre(page, 'hall');
    // The first finger presses the hall and drags it; a second finger comes down: the hall goes back.
    await touch('touchStart', [[h.x, h.y]]);
    await touch('touchMove', [[h.x + 40, h.y]]);
    await touch('touchStart', [[h.x + 40, h.y], [h.x + 140, h.y]]);
    expect(await attr(page, 'hall', 'x')).toBe(hallX);
    const under = await planAt(h.x + 90, h.y);
    // They spread to twice as far apart (about the same middle): twice the zoom.
    await touch('touchMove', [[h.x - 10, h.y], [h.x + 190, h.y]]);
    const zoomed = await viewBox();
    expect(zoomed[2] / box[2]).toBeCloseTo(0.5, 2);
    // They move together: the plan follows them.
    await touch('touchMove', [[h.x + 20, h.y + 30], [h.x + 220, h.y + 30]]);
    const now = await planAt(h.x + 120, h.y + 30);
    expect(now.x).toBeCloseTo(under.x, 0);
    expect(now.y).toBeCloseTo(under.y, 0);
    await touch('touchEnd', []);
    // Nothing in the plan changed, and nothing was chosen.
    expect(await svg()).toBe(text);
    expect(await attr(page, 'hall', 'x')).toBe(hallX);
    expect(await selection(page)).toEqual([]);
    // …and the page was told: the last selection-changed names nothing.
    await expect(page.locator('#log')).toHaveText('selected: (none)');
});

/** The turn handle's centre on screen. */
const turnHandle = (page: Page) => page.evaluate(() => {
    const r = document.getElementById('plan')!.shadowRoot!.querySelector('.turn-handle')?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
});
/** Drags the turn handle `degrees` round `about` (screen), as a hand would. */
async function dragTurn(page: Page, about: { x: number; y: number }, degrees: number) {
    const from = (await turnHandle(page))!;
    const at = (d: number) => { const r = d * Math.PI / 180, x = from.x - about.x, y = from.y - about.y; return { x: about.x + x * Math.cos(r) - y * Math.sin(r), y: about.y + x * Math.sin(r) + y * Math.cos(r) }; };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) { const p = at(degrees * i / 6); await page.mouse.move(p.x, p.y); }
}

test('plan editor: the turn handle turns a rect about its middle, shows the angle, and is one undo step', async ({ page }) => {
    await open(page);
    expect(await turnHandle(page)).toBeNull();
    const stairs = await centre(page, 'stairs');
    await page.mouse.click(stairs.x, stairs.y);
    await dragTurn(page, stairs, 40);
    await expect(page.locator('#plan .turn-label')).toHaveText('40°');
    await page.mouse.up();
    await expect(page.locator('#log')).toHaveText('selected: stairs');
    expect(await attr(page, 'stairs', 'transform')).toBe('rotate(40 110 330)');
    expect(await attr(page, 'stairs', 'width')).toBe('60');
    // The handle has gone round with it: another drag carries on from there, and settles on the quarter turn nearby.
    await dragTurn(page, stairs, 48);
    await page.mouse.up();
    expect(await attr(page, 'stairs', 'transform')).toBe('rotate(90 110 330)');
    await page.keyboard.press('Control+z');
    expect(await attr(page, 'stairs', 'transform')).toBe('rotate(40 110 330)');
    await page.keyboard.press('Control+z');
    expect(await attr(page, 'stairs', 'transform')).toBeNull();
});

test('plan editor: Shift turns by 15° steps; a press on the handle alone changes nothing', async ({ page }) => {
    await open(page);
    const stairs = await centre(page, 'stairs');
    await page.mouse.click(stairs.x, stairs.y);
    const h = (await turnHandle(page))!;
    await page.mouse.click(h.x, h.y);
    expect(await selection(page)).toEqual(['stairs']);
    expect(await page.evaluate(() => (document.getElementById('plan') as any).canUndo)).toBe(false);
    await page.keyboard.down('Shift');
    await dragTurn(page, stairs, 34);
    await page.mouse.up();
    await page.keyboard.up('Shift');
    expect(await attr(page, 'stairs', 'transform')).toBe('rotate(30 110 330)');
});

test('plan editor: a turned rect still moves on the grid and reshapes from its corners', async ({ page }) => {
    await open(page);
    await page.evaluate(() => { const e = document.getElementById('plan') as any; e.select(['stairs']); e.turn(['stairs'], 30); });
    expect(await page.evaluate(() => (document.getElementById('plan') as any).turnOf('stairs'))).toBe(30);
    await page.locator('#plan').focus();
    await page.keyboard.press('ArrowRight');
    expect(await attr(page, 'stairs', 'transform')).toBe('rotate(30 130 330)');
    expect(await page.locator('#plan rect.handle').count()).toBe(4);
    const corner = (i: number) => page.evaluate(i => { const r = document.getElementById('plan')!.shadowRoot!.querySelector(`[data-handle="${i}"]`)!.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, i);
    const fixed = await corner(0), grabbed = await corner(2);
    await page.keyboard.down('Alt');
    await page.mouse.move(grabbed.x, grabbed.y);
    await page.mouse.down();
    await page.mouse.move(grabbed.x + 30, grabbed.y + 25, { steps: 4 });
    await page.mouse.up();
    await page.keyboard.up('Alt');
    const after = await corner(0), moved = await corner(2);
    expect(Math.hypot(after.x - fixed.x, after.y - fixed.y)).toBeLessThan(1);
    expect(Math.hypot(moved.x - grabbed.x - 30, moved.y - grabbed.y - 25)).toBeLessThan(1);
    expect(await page.evaluate(() => (document.getElementById('plan') as any).turnOf('stairs'))).toBe(30);
});

test('plan editor: several shapes turn together about their middle; a circle has no handle unless the app says how it turns', async ({ page }) => {
    await open(page);
    await page.evaluate(() => { const e = document.getElementById('plan') as any; e.select(['hall', 'gallery']); });
    await page.evaluate(() => { (document.getElementById('plan') as any).turn(['hall', 'gallery'], 90); });
    // Hall (60..260, 60..380) and gallery (260..540, 60..380) about (300, 220): hall's middle (160, 220) goes to (300, 80).
    expect(await attr(page, 'hall', 'transform')).toBe('rotate(90 300 80)');
    expect(await attr(page, 'gallery', 'transform')).toBe('rotate(90 300 320)');
    await page.evaluate(() => {
        const e = document.getElementById('plan') as any;
        e.svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><circle id="model" data-fixture="model" cx="100" cy="100" r="10"/></svg>';
    });
    await page.evaluate(() => (document.getElementById('plan') as any).select(['model']));
    expect(await turnHandle(page)).toBeNull();
    await page.evaluate(() => { (document.getElementById('plan') as any).turnsBy = (a: Record<string, string>) => a['data-fixture'] === 'model' ? 'data-rotate' : 'transform'; });
    await dragTurn(page, await centre(page, 'model'), 60);
    await page.mouse.up();
    expect(await attr(page, 'model', 'data-rotate')).toBe('60');
    expect(await attr(page, 'model', 'transform')).toBeNull();
});

test('plan editor: a shape small enough for its handles to cover it moves by its middle, and still resizes by a corner', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
        const plan = document.getElementById('plan') as any;
        plan.svg = plan.svg.replace('<rect id="stairs"', '<rect id="picture" data-fixture="picture" x="255" y="100" width="5" height="20"/><circle id="light" data-fixture="light" cx="160" cy="160" r="4"/><rect id="stairs"');
    });
    await page.waitForTimeout(100);
    const scale = await page.evaluate(() => (document.getElementById('plan')!.shadowRoot!.querySelector('svg.view') as SVGSVGElement).getScreenCTM()!.a);
    expect(20 * scale).toBeLessThan(24);
    const box = async (id: string, names: string[]) => Promise.all(names.map(n => attr(page, id, n)));
    // The picture, already selected, dragged by its middle: 40 down, the same size, and still selected.
    await page.evaluate(() => (document.getElementById('plan') as any).select(['picture']));
    await page.waitForTimeout(100);
    await drag(page, await at(page, 257.5, 110), await at(page, 257.5, 150));
    expect(await box('picture', ['x', 'y', 'width', 'height'])).toEqual(['255', '140', '5', '20']);
    expect(await selection(page)).toEqual(['picture']);
    // Its corner still resizes it.
    await drag(page, await at(page, 260, 160), await at(page, 280, 200));
    expect(Number(await attr(page, 'picture', 'height'))).toBeGreaterThan(40);
    // A small circle moves by its middle and keeps its radius.
    await page.evaluate(() => (document.getElementById('plan') as any).select(['light']));
    await page.waitForTimeout(100);
    await drag(page, await at(page, 160, 160), await at(page, 200, 160));
    expect(await box('light', ['cx', 'cy', 'r'])).toEqual(['200', '160', '4']);
});

test('plan editor: a corner dragged level with the opposite one, or past it, never leaves a shape with no size', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
        const plan = document.getElementById('plan') as any;
        plan.svg = plan.svg.replace('<rect id="stairs"', '<rect id="picture" data-fixture="picture" x="220" y="100" width="5" height="60"/><rect id="stairs"');
    });
    await page.waitForTimeout(100);
    await page.evaluate(() => (document.getElementById('plan') as any).select(['picture']));
    await page.waitForTimeout(100);
    const box = async (id: string) => Promise.all(['x', 'y', 'width', 'height'].map(n => attr(page, id, n)));
    // The picture's bottom right corner dragged down: on the grid that's its left side's own line, and it keeps its 5.
    await drag(page, await at(page, 226, 160), await at(page, 226, 200));
    expect(await box('picture')).toEqual(['220', '100', '5', '100']);
    // The stairs' bottom right corner past the top left one: the shape is on the other side of that corner, 40 by 20.
    await page.evaluate(() => (document.getElementById('plan') as any).select(['stairs']));
    await page.waitForTimeout(100);
    await drag(page, await at(page, 140, 360), await at(page, 41, 281));
    expect(await box('stairs')).toEqual(['40', '280', '40', '20']);
});

test('plan editor: the handles are the same size on screen after a zoom and a Fit', async ({ page }) => {
    await open(page);
    const size = () => page.evaluate(() => Math.round(document.getElementById('plan')!.shadowRoot!.querySelector('.handle')!.getBoundingClientRect().width));
    await page.evaluate(() => (document.getElementById('plan') as any).select(['hall']));
    await page.waitForTimeout(100);
    const was = await size();
    await page.evaluate(() => (document.getElementById('plan') as any).zoom(0.05));
    await expect.poll(size).toBe(was);
    await page.evaluate(() => (document.getElementById('plan') as any).fit());
    await expect.poll(size).toBe(was);
});

test('plan editor: a picture under the plan is moved and measured, and is never in the plan', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
        const e = document.getElementById('plan') as any;
        const log = (window as any).said = [] as unknown[];
        for (const name of ['plan-changed', 'shape-created', 'underlay-changed', 'measured']) e.addEventListener(name, (x: CustomEvent) => log.push(name === 'measured' ? Math.round(x.detail.length) : name));
        e.underlay = { href: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>', x: 0, y: 0, width: 400, height: 300, opacity: 0.5 };
        e.tool = 'underlay';
    });
    const said = () => page.evaluate(() => (window as any).said);
    const svg = await page.evaluate(() => (document.getElementById('plan') as any).svg);
    const at = (x: number, y: number) => page.evaluate(([x, y]) => { const p = new DOMPoint(x, y).matrixTransform((document.getElementById('plan')!.shadowRoot!.querySelector('g.doc') as SVGGElement).getScreenCTM()!); return { x: p.x, y: p.y }; }, [x, y]);
    const where = () => page.evaluate(() => { const u = (document.getElementById('plan') as any).underlay; return [Math.round(u.x), Math.round(u.y)]; });
    // From on top of a shape: the picture moves, the shape doesn't.
    const [a, b] = [await at(200, 200), await at(300, 250)];
    await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 5 }); await page.mouse.up();
    expect(await where()).toEqual([100, 50]);
    await page.keyboard.press('Shift+ArrowRight');
    expect(await where()).toEqual([120, 50]);
    expect(await said()).toEqual(['underlay-changed', 'underlay-changed']);
    // Two ends by a drag, then by two clicks; Escape forgets the first.
    await page.evaluate(() => { (window as any).said.length = 0; (document.getElementById('plan') as any).tool = 'measure'; });
    await page.waitForTimeout(50);
    await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 5 }); await page.mouse.up();
    await page.mouse.click(b.x, b.y);
    await page.keyboard.press('Escape');
    await page.mouse.click(a.x, a.y);
    await page.mouse.click(b.x, b.y);
    expect(await said()).toEqual([112, 112]);
    expect(await page.evaluate(() => (document.getElementById('plan') as any).svg)).toBe(svg);
});

test('plan editor: copies by the keys, on this storey and another, and a mirror; one undo step each', async ({ page }) => {
    await open(page);
    await page.evaluate(() => {
        const e = document.getElementById('plan') as any;
        e.names = ['data-id'];
        e.mirrorsBy = (a: Record<string, string>, _kind: string, axis: string) => axis === 'x' && a['data-up'] === 'east' ? { 'data-up': 'west' } : {};
        e.svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><g data-fixture="level" data-level="0"><rect id="a" data-id="hall" data-up="east" x="20" y="20" width="60" height="40"/></g><g data-fixture="level" data-level="1"/></svg>';
        e.focus();
    });
    const picked = (...names: string[]) => page.evaluate(names => { const e = document.getElementById('plan') as any; return e.selection.map((id: string) => names.map(n => e.itemAttributes(id)[n] ?? null)); }, names);
    const count = () => page.evaluate(() => ((document.getElementById('plan') as any).svg.match(/<rect/g) ?? []).length);
    await page.evaluate(() => (document.getElementById('plan') as any).select(['a']));
    await page.keyboard.press('Control+d');
    expect(await picked('x', 'y', 'data-id')).toEqual([['60', '60', 'hall-2']]);
    await page.evaluate(() => (document.getElementById('plan') as any).mirror('x'));
    expect(await picked('x', 'data-up')).toEqual([['60', 'west']]);
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    expect(await count()).toBe(1);
    await page.evaluate(() => (document.getElementById('plan') as any).select(['a']));
    await page.keyboard.press('Control+c');
    await page.evaluate(() => { (document.getElementById('plan') as any).level = 1; });
    await page.keyboard.press('Control+v');
    expect(await picked('x', 'y')).toEqual([['20', '20']]);
    expect(await page.evaluate(() => (document.getElementById('plan') as any).svg.split('data-level="1"')[1].includes('hall-2'))).toBe(true);
    await page.keyboard.press('Control+x');
    expect(await count()).toBe(1);
    // Only to look at: nothing is pasted.
    await page.evaluate(() => { (document.getElementById('plan') as any).readonly = true; });
    await page.keyboard.press('Control+v');
    expect(await count()).toBe(1);
});

test('plan editor: a side is curved by its middle handle, drawn and picked as a curve, and the plan says only the number', async ({ page }) => {
    await open(page);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><polygon id="a" data-room="1" points="100,150 300,150 300,250 100,250" fill="#ccc"/><polygon id="b" points="0,0 80,0 80,60 0,60" fill="#ccc"/></svg>';
    await page.evaluate(svg => {
        const e = document.getElementById('plan') as any;
        e.svg = svg;
        e.focus();
    }, svg);
    const plan = <T>(what: (e: any) => T) => page.evaluate(`(${what})(document.getElementById('plan'))`) as Promise<T>;
    const at = (x: number, y: number) => page.evaluate(([x, y]) => {
        const p = new DOMPoint(x, y).matrixTransform((document.getElementById('plan')!.shadowRoot!.querySelector('svg.view') as SVGSVGElement).getScreenCTM()!);
        return { x: p.x, y: p.y };
    }, [x, y]);
    const drag = async (from: [number, number], to: [number, number]) => {
        const a = await at(...from), b = await at(...to);
        await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 6 }); await page.mouse.up();
        await page.waitForTimeout(60);
    };
    const curveHandles = () => plan(e => e.shadowRoot.querySelectorAll('.curve-handle').length);
    await plan(e => e.select(['a']));
    // Off unless the app names the attribute.
    expect(await curveHandles()).toBe(0);
    await plan(e => { e.curvesBy = (a: any) => a['data-room'] ? 'data-bulge' : undefined; });
    await page.waitForTimeout(50);
    expect(await curveHandles()).toBe(4);
    await drag([200, 150], [200, 100]);
    expect(await attr(page, 'a', 'data-bulge')).toBe('0.5 0 0 0');
    expect(await attr(page, 'a', 'points')).toBe('100,150 300,150 300,250 100,250');
    // What's saved has the number and nothing the editor drew with.
    const saved = await plan(e => e.svg as string);
    expect(saved).toContain('data-bulge="0.5 0 0 0"');
    expect(saved).not.toMatch(/<set|drawn/);
    // Drawn as a curve: the bow is painted and picks the shape; the selection's box reaches its top.
    const bow = await at(200, 110);
    expect(await page.evaluate(({ x, y }) => document.getElementById('plan')!.shadowRoot!.elementFromPoint(x, y)?.id, bow)).toBe('a');
    expect(await plan(e => Number(e.shadowRoot.querySelector('rect.selected').getAttribute('y')))).toBeCloseTo(100, 1);
    // Nearly straight settles on straight, and Undo brings each back.
    await drag([200, 100], [200, 148]);
    expect(await attr(page, 'a', 'data-bulge')).toBeNull();
    await page.keyboard.press('Control+z');
    expect(await attr(page, 'a', 'data-bulge')).toBe('0.5 0 0 0');
    await page.waitForTimeout(60);
    expect(await page.evaluate(({ x, y }) => document.getElementById('plan')!.shadowRoot!.elementFromPoint(x, y)?.id, bow)).toBe('a');
    // A point put on the curve leaves the line as it was; Alt+click takes the point, then the other side's curve, away.
    const top = await at(200, 100);
    await page.mouse.dblclick(top.x, top.y);
    expect(await attr(page, 'a', 'points')).toBe('100,150 200,100 300,150 300,250 100,250');
    expect(await attr(page, 'a', 'data-bulge')).toBe('0.236 0.236 0 0 0');
    await page.keyboard.press('Control+z');
    const side = await at(200, 100);
    await page.keyboard.down('Alt');
    await page.mouse.click(side.x, side.y);
    await page.keyboard.up('Alt');
    expect(await attr(page, 'a', 'data-bulge')).toBeNull();
    // A shape the app doesn't name has none.
    await plan(e => e.select(['b']));
    await page.waitForTimeout(50);
    expect(await curveHandles()).toBe(0);
});
