// The shape editor's ready-made shapes: a path's `d`, or a drawing somebody saved, read and put in a box.
import { DefaultPresetGroups, placePreset, presetBox, Presets, readPreset } from '../../src/Editors/ShapeEditor/shapePresets';
import { DefaultStyle, emptyDoc, marksBox, shapeToSvg, type LockedMark, type PathMark, type ShapeDoc } from '../../src/Editors/ShapeEditor/shapeModel';
import { parseShapeSvg } from '../../src/Editors/ShapeEditor/shapeSvg';

const measure = () => ({ x: 0, y: 0, w: 50, h: 50 });
const pen = { ...DefaultStyle, fill: '#ff0000' };
const box = { x: 10, y: 20, w: 200, h: 100 };
const file = (inner: string, size = '0 0 100 50') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${size}">${inner}</svg>`;

test('the editor has its own when the page gives none', () => {
    expect(DefaultPresetGroups.flatMap(g => g.shapes)).toEqual(Presets);
    for (const p of Presets) expect(readPreset(p)).not.toBeNull();
});

test('a path takes the colours in use and fills the box', () => {
    const drawing = readPreset({ id: 'a', name: 'A', d: 'M0 0L10 0L10 10Z' })!;
    const { marks, defs } = placePreset(drawing, box, pen, emptyDoc());
    expect(marks).toHaveLength(1);
    expect(marks[0]).toMatchObject({ kind: 'path', closed: true, fill: '#ff0000', stroke: DefaultStyle.stroke, width: DefaultStyle.width });
    expect(marks[0].group).toBeUndefined();
    expect(defs).toBeUndefined();
    expect(marksBox(marks)).toEqual(box);
});

test('a path with a hole keeps it', () => {
    const { marks } = placePreset(readPreset({ id: 'a', name: 'A', d: 'M0 0L10 0L10 10L0 10ZM2 2L8 2L8 8L2 8Z' })!, box, pen, emptyDoc());
    expect((marks[0] as PathMark).more).toHaveLength(1);
});

test('a saved drawing keeps its colours, goes in as one group, and its lines follow its size', () => {
    const svg = file('<rect x="0" y="0" width="50" height="50" fill="#00ff00"/><ellipse cx="75" cy="25" rx="25" ry="25" fill="none" stroke="#0000ff" stroke-width="4"/>');
    const drawing = readPreset({ id: 'mine', name: 'Mine', svg }, measure)!;
    const doc: ShapeDoc = { marks: placePreset(drawing, box, pen, emptyDoc()).marks };
    expect(doc.marks.map(m => [m.fill, m.stroke, m.width])).toEqual([['#00ff00', null, expect.any(Number)], [null, '#0000ff', 8]]);
    expect(doc.marks[0].group).toBeTruthy();
    expect(new Set(doc.marks.map(m => m.group)).size).toBe(1);
    // Again: nothing shared with the first.
    const again = placePreset(drawing, box, pen, doc).marks;
    expect(new Set([...doc.marks, ...again].map(m => m.id)).size).toBe(4);
    expect(again[0].group).not.toBe(doc.marks[0].group);
});

test('two drawings\' gradients of the same name are kept apart', () => {
    const of = (colour: string) => readPreset({ id: colour, name: colour, svg: file(`<defs><linearGradient id="g"><stop stop-color="${colour}"/></linearGradient></defs><rect width="50" height="50" fill="url(#g)"/>`) }, measure)!;
    const one = placePreset(of('#111111'), box, pen, emptyDoc());
    const two = placePreset(of('#222222'), box, pen, one);
    const used = (m: { marks: unknown[] }) => (m.marks[0] as LockedMark).markup.match(/url\(#([^)]+)\)/)![1];
    expect(used(one)).not.toBe(used(two));
    expect(one.defs).toContain(`id="${used(one)}"`);
    expect(two.defs).toContain(`id="${used(two)}"`);
    // Saved and opened again, both are there.
    const back = parseShapeSvg(shapeToSvg({ marks: [...one.marks, ...two.marks], defs: `${one.defs}${two.defs}` }), measure).doc;
    expect(back.marks).toHaveLength(2);
    expect(back.defs).toContain('#111111');
    expect(back.defs).toContain('#222222');
});

test('what can\'t go into another drawing is refused', () => {
    expect(readPreset({ id: 'a', name: 'A', svg: 'not a drawing' }, measure)).toBeNull();
    expect(readPreset({ id: 'a', name: 'A', svg: file('') }, measure)).toBeNull();
    expect(readPreset({ id: 'a', name: 'A', svg: file('<style>rect{fill:red}</style><rect class="x" width="9" height="9"/>') }, measure)).toBeNull();
    expect(readPreset({ id: 'a', name: 'A', d: '' })).toBeNull();
    expect(readPreset({ id: 'a', name: 'A' })).toBeNull();
});

test('Shift keeps the shape\'s own proportions, whichever way it\'s dragged', () => {
    const wide = { x: 0, y: 0, w: 90, h: 30 };
    expect(presetBox(wide, { x: 0, y: 0 }, { x: 60, y: 60 })).toEqual({ x: 0, y: 0, w: 60, h: 60 });
    expect(presetBox(wide, { x: 0, y: 0 }, { x: 60, y: 10 }, { even: true })).toEqual({ x: 0, y: 0, w: 60, h: 20 });
    expect(presetBox(wide, { x: 100, y: 100 }, { x: 40, y: 90 }, { even: true })).toEqual({ x: 40, y: 80, w: 60, h: 20 });
    expect(presetBox(wide, { x: 100, y: 100 }, { x: 160, y: 100 }, { even: true, fromCentre: true })).toEqual({ x: 40, y: 80, w: 120, h: 40 });
});
