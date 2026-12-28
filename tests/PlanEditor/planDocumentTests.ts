import { bulgesOf, bulgeTo, centreTurn, curvedPoints, dropBulge, ensureIds, levelOf, mirrorItem, ovalOf, parsePlan, planBounds, planItems, planLevels, rectTurn, renameCopies, reshapeRect, serializePlan, setAttributesOf, setBulges, sideMiddle, sidePoints, snapTo, splitBulge, translateItem, translatePoints, turnItem, turnOf } from '../../src/Editors/PlanEditor/planDocument';

const plan = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 440">
  <defs><pattern id="hatch"/></defs>
  <rect data-fixture="ground" x="20" y="20" width="560" height="400"/>
  <g data-fixture="level" data-level="0">
    <rect id="hall" data-fixture="room" x="60" y="60" width="200" height="320"/>
    <g data-fixture="room" id="apse"><rect x="300" y="60" width="100" height="100"/><path data-edge="north" d="M300 60 Q350 20 400 60"/></g>
  </g>
  <g data-fixture="level" data-level="1">
    <polygon data-fixture="room" points="60,60 200,60 200,200"/>
    <line data-fixture="wall" data-level="2" x1="0" y1="0" x2="10" y2="0"/>
  </g>
  <text x="120" y="230">Hall</text>
</svg>`;

describe('planDocument', () => {
    test('items: top-level shapes and those in storey groups, not the storeys or defs', () => {
        const root = parsePlan(plan);
        expect(planItems(root).map(e => e.localName)).toEqual(['rect', 'rect', 'g', 'polygon', 'line', 'text']);
    });

    test('storeys: an item\'s own data-level, else its group\'s, else 0', () => {
        const root = parsePlan(plan);
        expect(planItems(root).map(levelOf)).toEqual([0, 0, 0, 1, 2, 0]);
        expect(planLevels(root)).toEqual([0, 1, 2]);
    });

    test('ids are added where missing, without clashing', () => {
        const root = parsePlan(plan.replace('id="apse"', 'id="p2"'));
        ensureIds(root);
        expect(planItems(root).map(e => e.id)).toEqual(['p1', 'hall', 'p2', 'p3', 'p4', 'p5']);
    });

    test('moving: coordinates for plain shapes, a translate for paths, groups and transformed shapes', () => {
        const root = parsePlan(plan);
        const [ground, hall, apse, poly, line, text] = planItems(root);
        translateItem(hall, 10, -5);
        expect([hall.getAttribute('x'), hall.getAttribute('y')]).toEqual(['70', '55']);
        translateItem(apse, 1.5, 2);
        expect(apse.getAttribute('transform')).toBe('translate(1.5 2)');
        translateItem(apse, 1, 1);
        expect(apse.getAttribute('transform')).toBe('translate(1 1) translate(1.5 2)');
        translateItem(poly, 5, 5);
        expect(poly.getAttribute('points')).toBe('65,65 205,65 205,205');
        translateItem(line, 1, 2);
        expect(['x1', 'y1', 'x2', 'y2'].map(a => line.getAttribute(a))).toEqual(['1', '2', '11', '2']);
        translateItem(text, -20, 0);
        expect(text.getAttribute('x')).toBe('100');
        ground.setAttribute('transform', 'rotate(10)');
        translateItem(ground, 3, 4);
        // A rect turned about somewhere else (here the origin) is written about its own middle: its corner (20, 20) turned 10°, then moved.
        const corner = cornersOf(ground)[0], r = 10 * Math.PI / 180;
        expect(corner.x).toBeCloseTo(20 * Math.cos(r) - 20 * Math.sin(r) + 3, 2);
        expect(corner.y).toBeCloseTo(20 * Math.sin(r) + 20 * Math.cos(r) + 4, 2);
        expect(turnOf(ground, 'transform')).toBe(10);
        hall.setAttribute('transform', 'skewX(10)');
        translateItem(hall, 3, 4);
        expect(hall.getAttribute('transform')).toBe('translate(3 4) skewX(10)');
        expect(translatePoints('0 0, 10 10', 1, 1)).toBe('1,1 11,11');
    });

    test('attributes are set and removed; the plan serializes with its own root', () => {
        const root = parsePlan(plan);
        const hall = root.querySelector('#hall')!;
        setAttributesOf(hall, { 'data-label': 'Entrance Hall', 'data-fixture': null, width: '' });
        expect(hall.getAttribute('data-label')).toBe('Entrance Hall');
        expect(hall.hasAttribute('data-fixture') || hall.hasAttribute('width')).toBe(false);
        const text = serializePlan(root);
        expect(text.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 440">')).toBe(true);
        expect(text).toContain('data-label="Entrance Hall"');
    });

    test('snapping and bounds', () => {
        expect(snapTo(26, 25)).toBe(25);
        expect(snapTo(38, 25)).toBe(50);
        expect(snapTo(38, 0)).toBe(38);
        expect(planBounds(parsePlan(plan))).toEqual({ x: 0, y: 0, width: 600, height: 440 });
        expect(planBounds(parsePlan('<svg xmlns="http://www.w3.org/2000/svg" width="300px" height="200"/>'))).toEqual({ x: 0, y: 0, width: 300, height: 200 });
        expect(() => parsePlan('<html/>')).toThrow('Not an SVG plan');
    });
});

import { containerFor, cornersOf, formatPoints, nearestEdge, nearestPoint, parsePoints, rectFrom, snapAngle } from '../../src/Editors/PlanEditor/planDocument';

describe('planDocument: drawing', () => {
    test('points parse and format', () => {
        expect(parsePoints('0,0 10 5, 20,20')).toEqual([{ x: 0, y: 0 }, { x: 10, y: 5 }, { x: 20, y: 20 }]);
        expect(formatPoints([{ x: 1.23456, y: 2 }])).toBe('1.235,2');
    });

    test('Shift snaps to 45° steps, keeping the distance along the snapped direction', () => {
        expect(snapAngle({ x: 0, y: 0 }, { x: 100, y: 8 })).toEqual({ x: 100, y: 0 });
        expect(snapAngle({ x: 0, y: 0 }, { x: -6, y: 50 })).toEqual({ x: 0, y: 50 });
        const d = snapAngle({ x: 0, y: 0 }, { x: 50, y: 45 });
        expect(d.x).toBeCloseTo(47.5, 2);
        expect(d.y).toBeCloseTo(47.5, 2);
    });

    test('corners to snap to, the nearest within tolerance, and edges to add a point on', () => {
        const root = parsePlan(`<svg xmlns="http://www.w3.org/2000/svg"><rect x="10" y="10" width="100" height="50"/><polygon points="0,0 10,0 10,10"/><rect transform="rotate(5)" x="0" y="0" width="1" height="1"/></svg>`);
        const [rect, poly, turned] = Array.from(root.children);
        expect(cornersOf(rect)).toEqual([{ x: 10, y: 10 }, { x: 110, y: 10 }, { x: 110, y: 60 }, { x: 10, y: 60 }]);
        expect(cornersOf(poly)).toHaveLength(3);
        expect(cornersOf(turned)).toHaveLength(4);
        turned.setAttribute('transform', 'skewX(5)');
        expect(cornersOf(turned)).toEqual([]);
        expect(nearestPoint(cornersOf(rect), { x: 107, y: 12 }, 5)).toEqual({ x: 110, y: 10 });
        expect(nearestPoint(cornersOf(rect), { x: 60, y: 30 }, 5)).toBeUndefined();
        expect(nearestEdge(cornersOf(rect), true, { x: 60, y: 12 }, 5)).toEqual({ index: 0, at: { x: 60, y: 10 } });
        expect(nearestEdge(cornersOf(rect), true, { x: 12, y: 30 }, 5)).toEqual({ index: 3, at: { x: 10, y: 30 } });
        expect(nearestEdge(cornersOf(rect), false, { x: 12, y: 30 }, 5)).toBeUndefined();
    });

    test('rects from two corners, at least a minimum size', () => {
        expect(rectFrom({ x: 50, y: 40 }, { x: 10, y: 10 })).toEqual({ x: 10, y: 10, width: 40, height: 30 });
        expect(rectFrom({ x: 0, y: 0 }, { x: 0, y: 5 }, 10)).toEqual({ x: 0, y: 0, width: 10, height: 10 });
    });

    test('new shapes go in their storey\'s group, made in order when missing', () => {
        const flat = parsePlan('<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>');
        expect(containerFor(flat, 0)).toBe(flat);
        const root = parsePlan('<svg xmlns="http://www.w3.org/2000/svg"><g data-fixture="level" data-level="0"/><g data-fixture="level" data-level="2"/></svg>');
        expect(containerFor(root, 2)).toBe(root.children[1]);
        const one = containerFor(root, 1);
        expect(Array.from(root.children).map(g => g.getAttribute('data-level'))).toEqual(['0', '1', '2']);
        expect(one.getAttribute('data-fixture')).toBe('level');
        containerFor(root, -1);
        expect(Array.from(root.children).map(g => g.getAttribute('data-level'))).toEqual(['-1', '0', '1', '2']);
    });
});

describe('planDocument: turning', () => {
    const one = (markup: string) => planItems(parsePlan(`<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`))[0];
    const box = (el: Element) => ['x', 'y', 'width', 'height'].map(n => Number(el.getAttribute(n)));
    const near = (a: { x: number; y: number }, x: number, y: number) => { expect(a.x).toBeCloseTo(x, 1); expect(a.y).toBeCloseTo(y, 1); };

    test('a rect keeps its box and gets a rotate about its middle; back at 0 it has none', () => {
        const r = one('<rect x="0" y="0" width="40" height="20"/>');
        turnItem(r, 30, { x: 20, y: 10 });
        expect(box(r)).toEqual([0, 0, 40, 20]);
        expect(r.getAttribute('transform')).toBe('rotate(30 20 10)');
        turnItem(r, 340, { x: 20, y: 10 });
        expect(turnOf(r, 'transform')).toBe(10);
        turnItem(r, -10, { x: 20, y: 10 });
        expect(r.hasAttribute('transform')).toBe(false);
    });

    test('about another point (turned with others) its middle goes round too', () => {
        const r = one('<rect x="90" y="-10" width="20" height="20"/>');
        turnItem(r, 90, { x: 0, y: 0 });
        expect(box(r)).toEqual([-10, 90, 20, 20]);
        expect(turnOf(r, 'transform')).toBe(90);
    });

    test('points are moved; a circle goes round; an attribute holds the angle; what does not turn only moves', () => {
        const p = one('<polyline points="0,0 10,0"/>');
        turnItem(p, 90, { x: 0, y: 0 });
        expect(p.getAttribute('points')).toBe('0,0 0,10');
        const m = one('<circle cx="10" cy="0" r="2" data-rotate="350"/>');
        turnItem(m, 90, { x: 0, y: 0 }, 'data-rotate');
        expect([m.getAttribute('cx'), m.getAttribute('cy'), m.getAttribute('data-rotate')]).toEqual(['0', '10', '80']);
        turnItem(m, -80, { x: 0, y: 10 }, 'data-rotate');
        expect(m.hasAttribute('data-rotate')).toBe(false);
        const trees = one('<rect x="10" y="-5" width="10" height="10"/>');
        turnItem(trees, 90, { x: 0, y: 0 }, false);
        expect(trees.hasAttribute('transform')).toBe(false);
        expect(box(trees)).toEqual([-5, 10, 10, 10]);
        const path = one('<path d="M0 0H9" transform="scale(2)"/>');
        turnItem(path, 45, { x: 1, y: 2 });
        expect(path.getAttribute('transform')).toBe('rotate(45 1 2) scale(2)');
    });

    test('a turned rect moves as drawn, and offers its corners where they are', () => {
        const r = one('<rect x="0" y="0" width="40" height="20" transform="rotate(90 20 10)"/>');
        translateItem(r, 5, -5);
        expect(box(r)).toEqual([5, -5, 40, 20]);
        expect(r.getAttribute('transform')).toBe('rotate(90 25 5)');
        const [a, , c] = cornersOf(r);
        near(a, 35, -15); near(c, 15, 25);
    });

    test('a corner dragged keeps the opposite one, and the turn', () => {
        const r = one('<rect x="0" y="0" width="40" height="20" transform="rotate(30 20 10)"/>');
        const before = cornersOf(r)[0];
        reshapeRect(r, 2, { x: 60, y: 50 });
        const after = cornersOf(r);
        near(after[0], before.x, before.y); near(after[2], 60, 50);
        expect(turnOf(r, 'transform')).toBe(30);
    });

    test('a corner dragged level with the opposite one keeps the side; past it, another corner is at the pointer', () => {
        const r = one('<rect x="20" y="0" width="5" height="60"/>');
        expect(reshapeRect(r, 2, { x: 20.0000001, y: 100 }, 10)).toBe(2);
        expect(box(r)).toEqual([20, 0, 5, 100]);
        // From the left corner, level with the right side: it still runs left from it.
        expect(reshapeRect(r, 3, { x: 25, y: 80 }, 10)).toBe(3);
        expect(box(r)).toEqual([20, 0, 5, 80]);
        // A wide one stops at `least`, and a corner past the opposite one is another corner.
        const wide = one('<rect x="0" y="0" width="40" height="20"/>');
        expect(reshapeRect(wide, 2, { x: 0, y: 20 }, 10)).toBe(2);
        expect(box(wide)).toEqual([0, 0, 10, 20]);
        expect(reshapeRect(wide, 2, { x: -30, y: -10 }, 10)).toBe(0);
        expect(box(wide)).toEqual([-30, -10, 30, 10]);
    });

    test('a new width keeps the corner in its box where it is', () => {
        const r = one('<rect x="0" y="0" width="40" height="20" transform="rotate(30 20 10)"/>');
        const before = cornersOf(r)[0];
        setAttributesOf(r, { width: '80' });
        centreTurn(r);
        near(cornersOf(r)[0], before.x, before.y);
        const { about } = rectTurn(r)!, [x, y, w, h] = box(r);
        near(about, x + w / 2, y + h / 2);
    });
});

describe('mirroring and copying', () => {
    const el = (markup: string) => parsePlan(`<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`).children[0];
    const says = (e: Element, ...names: string[]) => names.map(n => e.getAttribute(n));

    test('a rect changes places and turns the other way; twice is where it began', () => {
        const r = el('<rect x="10" y="0" width="40" height="20" transform="rotate(30 30 10)"/>');
        mirrorItem(r, { x: 100, y: 0 }, 'x');
        expect(says(r, 'x', 'y', 'width', 'height', 'transform')).toEqual(['150', '0', '40', '20', 'rotate(330 170 10)']);
        mirrorItem(r, { x: 100, y: 0 }, 'x');
        expect(says(r, 'x', 'y', 'transform')).toEqual(['10', '0', 'rotate(30 30 10)']);
    });

    test('points, a circle, words and a path', () => {
        const about = { x: 50, y: 50 };
        const p = el('<polygon points="0,0 10,0 0,20"/>'); mirrorItem(p, about, 'y');
        expect(p.getAttribute('points')).toBe('0,100 10,100 0,80');
        const c = el('<circle cx="10" cy="20" r="5" data-rotate="30"/>'); mirrorItem(c, about, 'x', 'data-rotate');
        expect(says(c, 'cx', 'cy', 'data-rotate')).toEqual(['90', '20', '330']);
        mirrorItem(c, about, 'y', 'data-rotate');
        expect(says(c, 'cy', 'data-rotate')).toEqual(['80', '210']);
        const t = el('<text x="10" y="20">Way in</text>'); mirrorItem(t, about, 'x');
        expect(says(t, 'x', 'text-anchor', 'transform')).toEqual(['90', 'end', null]);
        const d = el('<path d="M0 0h10" transform="translate(5 5)"/>'); mirrorItem(d, about, 'x');
        expect(d.getAttribute('transform')).toBe('matrix(-1 0 0 1 100 0) translate(5 5)');
    });

    test('copies get ids and names of their own, and name each other', () => {
        const root = parsePlan(`<svg xmlns="http://www.w3.org/2000/svg"><rect id="p1" data-id="p1"/><rect id="b" data-id="hall"/><rect id="c" data-id="hall-2"/><rect id="d" data-between="hall p1, yard" data-href="#hall"/></svg>`);
        const copies = Array.from(root.children).filter(e => e.id !== 'c').map(e => root.appendChild(e.cloneNode(true)) as Element);
        renameCopies(root, copies, ['data-id'], ['data-between', 'data-href']);
        expect(copies.map(e => [e.id, e.getAttribute('data-id')])).toEqual([['p2', 'p2'], ['p3', 'hall-3'], ['p4', null]]);
        expect(says(copies[2], 'data-between', 'data-href')).toEqual(['hall-3 p2, yard', '#hall-3']);
        expect(says(root.children[3], 'data-between')).toEqual(['hall p1, yard']);
    });
});

describe('an oval', () => {
    test('fills its box, and is close to a true one all the way round', () => {
        for (const box of [{ x: 0, y: 0, width: 100, height: 100 }, { x: -20, y: 30, width: 400, height: 200 }, { x: 0, y: 0, width: 50, height: 90 }]) {
            const { points, bulges } = ovalOf(box), line = curvedPoints(points, bulges, true);
            expect([points.length, bulges.length]).toEqual([8, 8]);
            expect(bulges.every(b => b > 0 && b < 0.5)).toBe(true);
            const xs = line.map(p => p.x), ys = line.map(p => p.y), near = Math.min(box.width, box.height) * 0.005;
            for (const [got, want] of [[Math.min(...xs), box.x], [Math.max(...xs), box.x + box.width], [Math.min(...ys), box.y], [Math.max(...ys), box.y + box.height]]) expect(Math.abs(got - want)).toBeLessThan(near);
            for (const p of line) expect(Math.hypot((p.x - box.x) / box.width * 2 - 1, (p.y - box.y) / box.height * 2 - 1)).toBeCloseTo(1, 1);
            // No corner to see where two sides meet: under 4 degrees, beyond what a piece of the curve turns anyway.
            const turn = (i: number) => { const [a, b, c] = [line[(i + line.length - 1) % line.length], line[i], line[(i + 1) % line.length]], d = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x); return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180 / Math.PI; };
            for (const i of line.keys()) expect(turn(i)).toBeLessThan(6 + 4);
        }
    });
});

describe('curved sides', () => {
    const el = (markup: string) => parsePlan(`<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`).firstElementChild!;
    const a = { x: 0, y: 0 }, b = { x: 100, y: 0 };
    const near = (p: { x: number; y: number }, x: number, y: number) => { expect(p.x).toBeCloseTo(x, 6); expect(p.y).toBeCloseTo(y, 6); };

    test('one number a side, clamped, missing ones straight; none left takes the attribute away', () => {
        const p = el('<polygon points="0,0 100,0 100,80" data-bulge="0.5, -3"/>');
        expect(bulgesOf(p, 'data-bulge')).toEqual([0.5, -1, 0]);
        expect(bulgesOf(el('<polyline points="0,0 100,0 100,80" data-bulge="x 1 1"/>'), 'data-bulge')).toEqual([0, 1]);
        setBulges(p, 'data-bulge', [0, -0, 0.25]);
        expect(p.getAttribute('data-bulge')).toBe('0 0 0.25');
        setBulges(p, 'data-bulge', [0, -0, 0]);
        expect(p.hasAttribute('data-bulge')).toBe(false);
    });

    test('a half circle to the left of the way the points go, in pieces of 6 degrees; a drag gives the same number back', () => {
        const side = sidePoints(a, b, 1);
        expect(side.length).toBe(30);
        near(side[0], 0, 0);
        near(side[15], 50, -50);
        for (const p of side) expect(Math.hypot(p.x - 50, p.y)).toBeCloseTo(50, 6);
        near(sideMiddle(a, b, 1), 50, -50);
        near(sideMiddle(a, b, -0.4), 50, 20);
        expect(bulgeTo(a, b, { x: 70, y: 20 })).toBeCloseTo(-0.4, 6);
        expect(bulgeTo(a, b, { x: 50, y: -500 })).toBe(1);
        expect(sidePoints(a, b, 0)).toEqual([a]);
        expect(curvedPoints([a, b, { x: 100, y: 80 }], [0, 0], false)).toEqual([a, b, { x: 100, y: 80 }]);
    });

    test('a point put on a curve leaves its line as it was; one taken away leaves a straight side', () => {
        const [first, second] = splitBulge([1], 0, 0.5), top = { x: 50, y: -50 };
        for (const p of [...sidePoints(a, top, first), ...sidePoints(top, b, second)]) expect(Math.hypot(p.x - 50, p.y)).toBeCloseTo(50, 6);
        expect(splitBulge([0.2, 0, 0.3], 1, 0.5)).toEqual([0.2, 0, 0, 0.3]);
        expect(dropBulge([1, 2, 3, 4], 0, true)).toEqual([2, 3, 0]);
        expect(dropBulge([1, 2, 3, 4], 2, true)).toEqual([1, 0, 4]);
        expect(dropBulge([1, 2, 3], 0, false)).toEqual([2, 3]);
        expect(dropBulge([1, 2, 3], 3, false)).toEqual([1, 2]);
        expect(dropBulge([1, 2, 3], 1, false)).toEqual([0, 3]);
    });

    test('a mirror bends them the other way, and a turn leaves them', () => {
        const p = el('<polygon points="0,0 100,0 100,80" data-bulge="0.5 0 -0.2"/>');
        turnItem(p, 90, { x: 0, y: 0 });
        expect(p.getAttribute('data-bulge')).toBe('0.5 0 -0.2');
        mirrorItem(p, { x: 0, y: 0 }, 'x', 'transform', 'data-bulge');
        expect(p.getAttribute('data-bulge')).toBe('-0.5 0 0.2');
    });
});
