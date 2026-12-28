// The document juel-plan-editor edits: an SVG plan (any SVG; annotated ones,
// like Parterre's, carry their meaning in data-* attributes the editor leaves
// alone). Plain functions over the SVG DOM, so they run in tests without a
// layout engine: what the items are, which storey each is on, moving them,
// ids, attributes. The component adds the view and the pointer work.

export const SvgNs = 'http://www.w3.org/2000/svg';

/** The shapes and groups a plan is made of (text, use and images too). */
const ItemTags = new Set(['rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'path', 'g', 'text', 'use', 'image']);

/** A storey group: Parterre's `<g data-fixture="level" data-level="n">` (tracing paper). */
export const isLevelGroup = (el: Element) => el.localName === 'g' && el.getAttribute('data-fixture') === 'level';

/** The SVG text as a document; throws when it isn't an SVG. */
export function parsePlan(svg: string): SVGSVGElement {
    const doc = new DOMParser().parseFromString(svg || `<svg xmlns="${SvgNs}" viewBox="0 0 1000 1000"/>`, 'image/svg+xml');
    const root = doc.documentElement;
    if (root.localName !== 'svg' || doc.querySelector('parsererror')) throw new Error('Not an SVG plan');
    return root as unknown as SVGSVGElement;
}

/**
 * The items you select and move: the root's own shapes and groups, and those
 * inside storey groups (but not the storey groups themselves). A shape inside an
 * item group (a room's curved edge) belongs to that group.
 */
export function planItems(root: Element): Element[] {
    const items: Element[] = [];
    for (const child of Array.from(root.children)) {
        if (isLevelGroup(child)) {
            for (const inner of Array.from(child.children)) if (ItemTags.has(inner.localName)) items.push(inner);
        } else if (ItemTags.has(child.localName) && child.localName !== 'defs') items.push(child);
    }
    return items;
}

/** An item's storey: its own `data-level`, else its storey group's, else 0 (Parterre's rule). */
export function levelOf(el: Element): number {
    for (let node: Element | null = el; node; node = node.parentElement) {
        const level = node.getAttribute('data-level');
        if (level !== null && level.trim() !== '' && Number.isFinite(Number(level))) return Number(level);
    }
    return 0;
}

/** The storeys the plan has: its storey groups' and items' `data-level`s, and 0. */
export function planLevels(root: Element): number[] {
    const levels = new Set<number>([0]);
    for (const g of Array.from(root.children).filter(isLevelGroup)) levels.add(levelOf(g));
    for (const item of planItems(root)) levels.add(levelOf(item));
    return [...levels].sort((a, b) => a - b);
}

/** Every item gets an `id` (`p1`, `p2`…) if it has none, so selection and the app can name it. */
export function ensureIds(root: Element): void {
    const used = new Set(Array.from(root.querySelectorAll('[id]')).map(e => e.id));
    let n = 1;
    for (const item of planItems(root)) {
        if (item.id) continue;
        while (used.has(`p${n}`)) n++;
        item.setAttribute('id', `p${n}`);
        used.add(`p${n}`);
    }
}

/** The SVG text of a plan (with an XML declaration only if it had one). */
export function serializePlan(root: Element): string {
    return new XMLSerializer().serializeToString(root);
}

const num = (el: Element, name: string) => Number(el.getAttribute(name) ?? 0) || 0;
const fmt = (n: number) => String(Math.round(n * 1000) / 1000);

/** `points` moved by (dx, dy): `x,y x,y` or `x y x y`. */
export function translatePoints(points: string, dx: number, dy: number): string {
    const values = (points.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);
    const pairs: string[] = [];
    for (let i = 0; i + 1 < values.length; i += 2) pairs.push(`${fmt(values[i] + dx)},${fmt(values[i + 1] + dy)}`);
    return pairs.join(' ');
}

/**
 * Moves an item by (dx, dy) in its parent's units: a rect, circle, ellipse,
 * line, polygon, polyline, text or image without a transform, or a turned rect, gets new
 * coordinates; anything else (a path, a group, a transformed shape) gets a
 * `translate()` in front of its transform, which renders the same.
 */
export function translateItem(el: Element, dx: number, dy: number): void {
    if (!dx && !dy) return;
    const plain = !el.getAttribute('transform');
    const set = (name: string, v: number) => el.setAttribute(name, fmt(v));
    const turned = rectTurn(el);
    if (turned?.degrees) {
        // One turned about somewhere else (a plan from outside) is about its own middle first.
        centreTurn(el);
        placeRect(el, { x: num(el, 'x') + dx, y: num(el, 'y') + dy, width: num(el, 'width'), height: num(el, 'height') }, turned.degrees);
        return;
    }
    if (plain && ['rect', 'image', 'use'].includes(el.localName) && el.hasAttribute('x') === el.hasAttribute('y')) {
        set('x', num(el, 'x') + dx); set('y', num(el, 'y') + dy);
    } else if (plain && (el.localName === 'circle' || el.localName === 'ellipse')) {
        set('cx', num(el, 'cx') + dx); set('cy', num(el, 'cy') + dy);
    } else if (plain && el.localName === 'line') {
        set('x1', num(el, 'x1') + dx); set('y1', num(el, 'y1') + dy);
        set('x2', num(el, 'x2') + dx); set('y2', num(el, 'y2') + dy);
    } else if (plain && (el.localName === 'polygon' || el.localName === 'polyline')) {
        el.setAttribute('points', translatePoints(el.getAttribute('points') ?? '', dx, dy));
    } else if (plain && el.localName === 'text' && !/[\s,]/.test((el.getAttribute('x') ?? '') + (el.getAttribute('y') ?? ''))) {
        set('x', num(el, 'x') + dx); set('y', num(el, 'y') + dy);
    } else {
        const rest = el.getAttribute('transform');
        el.setAttribute('transform', `translate(${fmt(dx)} ${fmt(dy)})${rest ? ` ${rest}` : ''}`);
    }
}

/** Sets attributes on an element; null (or '') removes one. */
export function setAttributesOf(el: Element, attributes: Record<string, string | null>): void {
    for (const [name, value] of Object.entries(attributes)) {
        if (value === null || value === '') el.removeAttribute(name);
        else el.setAttribute(name, value);
    }
}

/** An element's attributes as a plain object. */
export function attributesOf(el: Element): Record<string, string> {
    return Object.fromEntries(Array.from(el.attributes).map(a => [a.name, a.value]));
}

/** `value` to the nearest multiple of `step` (unchanged when step is 0 or less). */
export const snapTo = (value: number, step: number) => step > 0 ? Math.round(value / step) * step : value;

export interface Point { x: number; y: number }

/** `x,y x,y` (or `x y x y`) as points. */
export function parsePoints(points: string): Point[] {
    const values = (points.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);
    const out: Point[] = [];
    for (let i = 0; i + 1 < values.length; i += 2) out.push({ x: values[i], y: values[i + 1] });
    return out;
}

/** Points as a `points` attribute: `x,y x,y`. */
export const formatPoints = (points: Point[]) => points.map(p => `${fmt(p.x)},${fmt(p.y)}`).join(' ');

/**
 * `to`, its angle from `from` snapped to 45° steps (horizontal, vertical,
 * diagonal), keeping its distance along that direction: Shift while drawing.
 */
export function snapAngle(from: Point, to: Point): Point {
    const dx = to.x - from.x, dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    if (!length) return { ...to };
    const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
    // Project onto the snapped direction, so a near-horizontal line keeps its length along x.
    const along = dx * Math.cos(angle) + dy * Math.sin(angle);
    return { x: from.x + Math.round(along * Math.cos(angle) * 1000) / 1000, y: from.y + Math.round(along * Math.sin(angle) * 1000) / 1000 };
}

/** `p` turned by `degrees` (clockwise on screen) about `about`. */
export function turnPoint(p: Point, about: Point, degrees: number): Point {
    const r = degrees * Math.PI / 180, cos = Math.cos(r), sin = Math.sin(r), dx = p.x - about.x, dy = p.y - about.y;
    return { x: about.x + dx * cos - dy * sin, y: about.y + dx * sin + dy * cos };
}

/** An angle as 0 up to 360, to a thousandth. */
export const wholeTurn = (degrees: number) => { const d = Math.round((((degrees % 360) + 360) % 360) * 1000) / 1000; return d === 360 ? 0 : d; };

/**
 * How a `<rect>` is turned: the degrees of its `transform="rotate(a cx cy)"` and the point it turns about; 0 for a rect
 * with no transform. Null for any other transform, or another kind of shape.
 */
export function rectTurn(el: Element): { degrees: number; about: Point } | null {
    if (el.localName !== 'rect') return null;
    const middle = { x: num(el, 'x') + num(el, 'width') / 2, y: num(el, 'y') + num(el, 'height') / 2 };
    const text = (el.getAttribute('transform') ?? '').trim();
    if (!text) return { degrees: 0, about: middle };
    const m = /^rotate\(\s*([^\s,)]+)(?:[\s,]+([^\s,)]+)[\s,]+([^\s,)]+))?\s*\)$/.exec(text);
    if (!m) return null;
    const [degrees, x, y] = [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0)];
    return [degrees, x, y].every(Number.isFinite) ? { degrees, about: { x, y } } : null;
}

/** Writes a rect's box and its turn, about its own middle (no transform when it isn't turned). */
function placeRect(el: Element, box: { x: number; y: number; width: number; height: number }, degrees: number): void {
    const turn = wholeTurn(degrees);
    setAttributesOf(el, {
        x: fmt(box.x), y: fmt(box.y), width: fmt(box.width), height: fmt(box.height),
        transform: turn ? `rotate(${fmt(turn)} ${fmt(box.x + box.width / 2)} ${fmt(box.y + box.height / 2)})` : null,
    });
}

/**
 * A turned rect whose box has changed (its width, say) is written about its own middle again, looking the same: the
 * corner that stayed in its box stays where it is on the plan.
 */
export function centreTurn(el: Element): void {
    const turned = rectTurn(el);
    if (!turned || !el.getAttribute('transform')) return;
    const width = num(el, 'width'), height = num(el, 'height');
    const middle = { x: num(el, 'x') + width / 2, y: num(el, 'y') + height / 2 };
    if (Math.hypot(middle.x - turned.about.x, middle.y - turned.about.y) < 0.002) return;
    const at = turnPoint(middle, turned.about, turned.degrees);
    placeRect(el, { x: at.x - width / 2, y: at.y - height / 2, width, height }, turned.degrees);
}

/**
 * A turned (or upright) rect's corner `index` dragged to `p`: the opposite corner stays put, and so does its turn. Dragged
 * level with the opposite corner, a side stays as thick as it was, `least` at most, and never goes to nothing. Returns
 * which corner is at `p` now: another one once it's dragged past the opposite corner, for the next step of the same drag.
 */
export function reshapeRect(el: Element, index: number, p: Point, least = 0): number {
    const turned = rectTurn(el);
    if (!turned) return index;
    const x = num(el, 'x'), y = num(el, 'y'), w = num(el, 'width'), h = num(el, 'height');
    const opposite = [{ x: x + w, y: y + h }, { x, y: y + h }, { x, y }, { x: x + w, y }][index];
    const to = turnPoint(p, turned.about, -turned.degrees);
    // Which way each side runs from the opposite corner: as it did when `p` is level with it (as near as it's written).
    const run = (by: number, was: number, side: 1 | -1) => least && Math.abs(by) < 0.001 ? side * Math.min(was || least, least) : by;
    const across = run(to.x - opposite.x, w, index === 1 || index === 2 ? 1 : -1);
    const down = run(to.y - opposite.y, h, index >= 2 ? 1 : -1);
    const box = rectFrom(opposite, { x: opposite.x + across, y: opposite.y + down });
    setAttributesOf(el, { x: fmt(box.x), y: fmt(box.y), width: fmt(box.width), height: fmt(box.height) });
    centreTurn(el);
    return down > 0 ? (across > 0 ? 2 : 3) : (across > 0 ? 1 : 0);
}

/**
 * What turning does to an item: `transform` turns the shape (a rect gets `rotate()` about its middle; a polygon's,
 * polyline's or line's points are moved; anything else gets a `rotate()` in front of its transform); an attribute's name
 * (`data-rotate`) keeps its angle there, in degrees clockwise, and the shape itself isn't turned; `false`: it doesn't turn.
 */
export type TurnBy = 'transform' | false | (string & {});

/** An item's angle: a rect's turn, or its attribute's. 0 for a shape whose points were moved. */
export function turnOf(el: Element, by: TurnBy): number {
    if (!by) return 0;
    return wholeTurn(by === 'transform' ? rectTurn(el)?.degrees ?? 0 : num(el, by));
}

/** Turns an item by `degrees` (clockwise) about a point in its parent's units. One that doesn't turn (`by` false) only moves round it. */
export function turnItem(el: Element, degrees: number, about: Point, by: TurnBy = 'transform'): void {
    if (!degrees) return;
    const rect = rectTurn(el);
    if (rect) {
        const width = num(el, 'width'), height = num(el, 'height');
        const middle = turnPoint({ x: num(el, 'x') + width / 2, y: num(el, 'y') + height / 2 }, rect.about, rect.degrees);
        const at = turnPoint(middle, about, degrees);
        placeRect(el, { x: at.x - width / 2, y: at.y - height / 2, width, height }, rect.degrees + (by === 'transform' ? degrees : 0));
    } else if (!el.getAttribute('transform') && (el.localName === 'circle' || el.localName === 'ellipse' && by !== 'transform')) {
        const at = turnPoint({ x: num(el, 'cx'), y: num(el, 'cy') }, about, degrees);
        setAttributesOf(el, { cx: fmt(at.x), cy: fmt(at.y) });
    } else if (!el.getAttribute('transform') && el.localName === 'line') {
        const a = turnPoint({ x: num(el, 'x1'), y: num(el, 'y1') }, about, degrees), b = turnPoint({ x: num(el, 'x2'), y: num(el, 'y2') }, about, degrees);
        setAttributesOf(el, { x1: fmt(a.x), y1: fmt(a.y), x2: fmt(b.x), y2: fmt(b.y) });
    } else if (!el.getAttribute('transform') && (el.localName === 'polygon' || el.localName === 'polyline')) {
        el.setAttribute('points', formatPoints(parsePoints(el.getAttribute('points') ?? '').map(p => turnPoint(p, about, degrees))));
    } else {
        const rest = el.getAttribute('transform');
        el.setAttribute('transform', `rotate(${fmt(degrees)} ${fmt(about.x)} ${fmt(about.y)})${rest ? ` ${rest}` : ''}`);
    }
    if (by && by !== 'transform') setAttributesOf(el, { [by]: turnOf(el, by) + degrees ? fmt(wholeTurn(turnOf(el, by) + degrees)) : null });
}

/**
 * Curved sides. A polygon or polyline can say in an attribute how far each side curves: one number a side, in the order its
 * points go, 0 straight. It's how far the side's middle stands off the straight line as a share of half that line (1 a half
 * circle, the most); above 0 curves to the left of the way the points go, as seen on the plan. Parterre's `data-bulge`.
 */
export function bulgesOf(el: Element, name: string): number[] {
    const count = parsePoints(el.getAttribute('points') ?? '').length - (el.localName === 'polygon' ? 0 : 1);
    const said = (el.getAttribute(name) ?? '').split(/[\s,]+/).filter(Boolean).map(Number);
    return Array.from({ length: Math.max(count, 0) }, (_, i) => Number.isFinite(said[i]) ? Math.max(-1, Math.min(1, said[i])) : 0);
}

/** Writes the sides' curves; with every side straight the attribute goes. */
export function setBulges(el: Element, name: string, bulges: number[]): void {
    setAttributesOf(el, { [name]: bulges.some(b => fmt(b) !== '0' && fmt(b) !== '-0') ? bulges.map(b => fmt(b).replace(/^-0$/, '0')).join(' ') : null });
}

/** The points along one side, its first end first and its last left out: just that end when it's straight, else pieces of at most 6 degrees. */
export function sidePoints(a: Point, b: Point, bulge: number): Point[] {
    const chord = Math.hypot(b.x - a.x, b.y - a.y);
    if (Math.abs(bulge) < 1e-3 || chord < 1e-9) return [a];
    const dx = (b.x - a.x) / chord, dy = (b.y - a.y) / chord, way = Math.sign(bulge);
    const rise = Math.abs(bulge) * chord / 2, radius = (chord * chord / 4 + rise * rise) / (2 * rise), half = 2 * Math.atan(Math.abs(bulge));
    const pieces = Math.max(Math.ceil(2 * half / (Math.PI / 30) - 1e-9), 2);
    return Array.from({ length: pieces }, (_, k) => {
        if (!k) return a;
        const angle = -half + 2 * half * k / pieces;
        const along = chord / 2 + radius * Math.sin(angle), off = (rise - radius + radius * Math.cos(angle)) * way;
        return { x: a.x + dx * along + dy * off, y: a.y + dy * along - dx * off };
    });
}

/** A polygon's or polyline's outline with its curved sides drawn out. */
export function curvedPoints(points: Point[], bulges: number[], closed: boolean): Point[] {
    return points.flatMap((a, i) => i === points.length - 1 && !closed ? [a] : sidePoints(a, points[(i + 1) % points.length], bulges[i] ?? 0));
}

/** The middle of a side, on its curve. */
export function sideMiddle(a: Point, b: Point, bulge: number): Point {
    return { x: (a.x + b.x) / 2 + (b.y - a.y) / 2 * bulge, y: (a.y + b.y) / 2 - (b.x - a.x) / 2 * bulge };
}

/** How far a side curves for its middle to stand level with `p`: at most a half circle either way. */
export function bulgeTo(a: Point, b: Point, p: Point): number {
    const chord2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    if (chord2 < 1e-9) return 0;
    const off = (p.x - (a.x + b.x) / 2) * (b.y - a.y) - (p.y - (a.y + b.y) / 2) * (b.x - a.x);
    return Math.max(-1, Math.min(1, 2 * off / chord2));
}

/**
 * An oval that fills `box`, as eight points with curved sides (a circle when the box is square): within about 1% of its
 * shorter half of a true one at twice as long as it's wide. A side's middle is at each end and each flat, not a point:
 * the sides then meet almost without a corner. Its points go round from just past the right-hand end, down the page first.
 */
export function ovalOf(box: { x: number; y: number; width: number; height: number }): { points: Point[]; bulges: number[] } {
    const at = (step: number) => ({
        x: box.x + box.width / 2 * (1 + Math.cos(step * Math.PI / 8)), y: box.y + box.height / 2 * (1 + Math.sin(step * Math.PI / 8)),
    });
    const points = Array.from({ length: 8 }, (_, i) => at(i * 2 + 1));
    return { points, bulges: points.map((p, i) => bulgeTo(p, points[(i + 1) % 8], at(i * 2 + 2))) };
}

/** The curves after a point is put on side `index`, `share` (0 to 1) of the way along it: the two halves keep the line it had. */
export function splitBulge(bulges: number[], index: number, share: number): number[] {
    const angle = Math.atan(bulges[index] ?? 0);
    return [...bulges.slice(0, index), Math.tan(angle * share), Math.tan(angle * (1 - share)), ...bulges.slice(index + 1)];
}

/** The curves after point `index` goes: the two sides that met there are one straight one (an open line's end takes its side with it). */
export function dropBulge(bulges: number[], index: number, closed: boolean): number[] {
    const next = [...bulges];
    if (!closed && (index === 0 || index === bulges.length)) { next.splice(index === 0 ? 0 : index - 1, 1); return next; }
    next.splice(index, 1);
    next[index === 0 ? next.length - 1 : index - 1] = 0;
    return next;
}

/** Which way a mirror swaps: `x` left and right, `y` top and bottom. */
export type MirrorAxis = 'x' | 'y';

/**
 * Mirrors an item about a point in its parent's units. A rect stays a rect, turned the other way; a polygon's, polyline's
 * or line's points move; a circle, a picture and words only change places (words aren't written backwards); a path or a
 * group gets a mirroring `matrix()` in front of its transform. An angle kept in an attribute (`by`) is mirrored there, and
 * the sides' curves (in the attribute `curves` names) bend the other way.
 */
export function mirrorItem(el: Element, about: Point, axis: MirrorAxis, by: TurnBy = 'transform', curves?: string): void {
    const flip = (p: Point): Point => axis === 'x' ? { x: 2 * about.x - p.x, y: p.y } : { x: p.x, y: 2 * about.y - p.y };
    const plain = !el.getAttribute('transform'), rect = rectTurn(el), at = (x: string, y: string) => flip({ x: num(el, x), y: num(el, y) });
    if (rect) {
        const width = num(el, 'width'), height = num(el, 'height');
        const middle = flip(turnPoint({ x: num(el, 'x') + width / 2, y: num(el, 'y') + height / 2 }, rect.about, rect.degrees));
        placeRect(el, { x: middle.x - width / 2, y: middle.y - height / 2, width, height }, -rect.degrees);
    } else if (plain && (el.localName === 'circle' || el.localName === 'ellipse')) {
        const c = at('cx', 'cy');
        setAttributesOf(el, { cx: fmt(c.x), cy: fmt(c.y) });
    } else if (plain && el.localName === 'line') {
        const a = at('x1', 'y1'), b = at('x2', 'y2');
        setAttributesOf(el, { x1: fmt(a.x), y1: fmt(a.y), x2: fmt(b.x), y2: fmt(b.y) });
    } else if (plain && (el.localName === 'polygon' || el.localName === 'polyline')) {
        el.setAttribute('points', formatPoints(parsePoints(el.getAttribute('points') ?? '').map(flip)));
        if (curves && el.hasAttribute(curves)) setBulges(el, curves, bulgesOf(el, curves).map(b => -b));
    } else if (plain && el.localName === 'image') {
        const width = num(el, 'width'), height = num(el, 'height'), c = flip({ x: num(el, 'x') + width / 2, y: num(el, 'y') + height / 2 });
        setAttributesOf(el, { x: fmt(c.x - width / 2), y: fmt(c.y - height / 2) });
    } else if (plain && el.localName === 'text') {
        const p = at('x', 'y'), anchor = el.getAttribute('text-anchor') ?? 'start';
        setAttributesOf(el, { x: fmt(p.x), y: fmt(p.y), ...(axis === 'x' && anchor !== 'middle' ? { 'text-anchor': anchor === 'end' ? null : 'end' } : {}) });
    } else {
        const rest = el.getAttribute('transform');
        el.setAttribute('transform', `matrix(${axis === 'x' ? `-1 0 0 1 ${fmt(2 * about.x)} 0` : `1 0 0 -1 0 ${fmt(2 * about.y)}`})${rest ? ` ${rest}` : ''}`);
    }
    if (by && by !== 'transform') {
        const next = wholeTurn(axis === 'x' ? -turnOf(el, by) : 180 - turnOf(el, by));
        setAttributesOf(el, { [by]: next ? fmt(next) : null });
    }
}

/**
 * Gives `copies` (already in `root`, each still with the id of what it was copied from) ids and names of their own. `names`
 * are the attributes that name a shape: one that was the shape's id is the new id, any other gets the next free number
 * (`hall`: `hall-2`). In `refersBy` attributes (lists of names, a `#` in front or not) a copy that named another of the
 * copies names the new one; a name from outside them stays.
 */
export function renameCopies(root: Element, copies: Element[], names: string[] = [], refersBy: string[] = []): void {
    const others = Array.from(root.querySelectorAll('*')).filter(e => !copies.some(c => c.contains(e)));
    const ids = new Set(others.map(e => e.id).filter(Boolean));
    const used = new Set(others.flatMap(e => names.map(n => e.getAttribute(n) ?? '')).filter(Boolean));
    const now = new Map<string, string>();
    let n = 1;
    for (const el of copies) {
        // Ids inside a group: only one shape may have each.
        for (const inner of Array.from(el.querySelectorAll('[id]'))) if (ids.has(inner.id)) inner.removeAttribute('id'); else ids.add(inner.id);
        const was = el.id;
        while (ids.has(`p${n}`) || used.has(`p${n}`)) n++;
        const id = `p${n}`;
        ids.add(id);
        el.setAttribute('id', id);
        for (const name of names) {
            const value = el.getAttribute(name);
            if (!value) continue;
            let next = value === was ? id : value;
            const base = value.replace(/-\d+$/, '');
            for (let k = 2; used.has(next); k++) next = `${base}-${k}`;
            used.add(next);
            if (next !== value) now.set(value, next);
            el.setAttribute(name, next);
        }
    }
    for (const el of copies) for (const name of refersBy) {
        const value = el.getAttribute(name);
        if (value) el.setAttribute(name, value.split(/([\s,]+)/).map(w => w.startsWith('#') ? `#${now.get(w.slice(1)) ?? w.slice(1)}` : now.get(w) ?? w).join(''));
    }
}

/** The corners and vertices an item offers to snap to, in its parent's units (a turned rect's where they are); [] for other transformed ones and paths. */
export function cornersOf(el: Element): Point[] {
    const turned = rectTurn(el);
    if (el.getAttribute('transform') && !turned) return [];
    const n = (name: string) => Number(el.getAttribute(name) ?? 0) || 0;
    switch (el.localName) {
        case 'rect': { const x = n('x'), y = n('y'), w = n('width'), h = n('height'); const box = [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }]; return turned?.degrees ? box.map(p => turnPoint(p, turned.about, turned.degrees)) : box; }
        case 'line': return [{ x: n('x1'), y: n('y1') }, { x: n('x2'), y: n('y2') }];
        case 'polygon': case 'polyline': return parsePoints(el.getAttribute('points') ?? '');
        case 'circle': case 'ellipse': return [{ x: n('cx'), y: n('cy') }];
        default: return [];
    }
}

/** The nearest of `candidates` to `p` within `tolerance`, or undefined. */
export function nearestPoint(candidates: Point[], p: Point, tolerance: number): Point | undefined {
    let best: Point | undefined, bestD = tolerance;
    for (const c of candidates) {
        const d = Math.hypot(c.x - p.x, c.y - p.y);
        if (d <= bestD) { best = c; bestD = d; }
    }
    return best;
}

/** Where on a polyline/polygon's edges `p` lands within `tolerance`: the edge's index (the point goes after it) and the point on it. */
export function nearestEdge(points: Point[], closed: boolean, p: Point, tolerance: number): { index: number; at: Point } | undefined {
    let best: { index: number; at: Point } | undefined, bestD = tolerance;
    const count = closed ? points.length : points.length - 1;
    for (let i = 0; i < count; i++) {
        const a = points[i], b = points[(i + 1) % points.length];
        const lx = b.x - a.x, ly = b.y - a.y, len2 = lx * lx + ly * ly;
        if (!len2) continue;
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * lx + (p.y - a.y) * ly) / len2));
        const at = { x: a.x + t * lx, y: a.y + t * ly };
        const d = Math.hypot(at.x - p.x, at.y - p.y);
        if (d <= bestD) { best = { index: i, at }; bestD = d; }
    }
    return best;
}

/** A rect's attributes from two corners (any order), at least `min` each way. */
export function rectFrom(a: Point, b: Point, min = 0): { x: number; y: number; width: number; height: number } {
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    return { x, y, width: Math.max(min, Math.abs(b.x - a.x)), height: Math.max(min, Math.abs(b.y - a.y)) };
}

/**
 * The group new shapes on storey `level` go in: its storey group, made if there's
 * none (level 0 without groups: the root, unless `group` asks for a group anyway,
 * to give the storey a name or height).
 */
export function containerFor(root: Element, level: number, group = false): Element {
    const groups = Array.from(root.children).filter(isLevelGroup);
    const found = groups.find(g => levelOf(g) === level);
    if (found) return found;
    if (level === 0 && !groups.length && !group) return root;
    const g = root.ownerDocument.createElementNS(SvgNs, 'g');
    g.setAttribute('data-fixture', 'level');
    g.setAttribute('data-level', String(level));
    // In storey order among the others.
    const after = groups.filter(o => levelOf(o) < level).pop();
    if (after) after.after(g);
    else if (groups.length) groups[0].before(g);
    else root.appendChild(g);
    return g;
}

/** The plan's own area: its viewBox, else its width and height, else 1000 square. */
export function planBounds(root: Element): { x: number; y: number; width: number; height: number } {
    const box = (root.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
    if (box.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0) return { x: box[0], y: box[1], width: box[2], height: box[3] };
    const width = parseFloat(root.getAttribute('width') ?? ''), height = parseFloat(root.getAttribute('height') ?? '');
    return width > 0 && height > 0 ? { x: 0, y: 0, width, height } : { x: 0, y: 0, width: 1000, height: 1000 };
}
