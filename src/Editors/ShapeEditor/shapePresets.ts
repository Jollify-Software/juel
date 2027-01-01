// The ready-made shapes of <juel-shape-editor>: press, drag, there's your heart. Each is an ordinary closed path, so once
// drawn it's a mark like any other, and its points can be changed. Written here as a path's `d`, in any size: it's
// stretched to the box you drag.
//
// A page can give its own list (the editor's `presets`), in groups. A shape there is a path's `d`, or a whole SVG file
// (`svg`): a drawing somebody saved, which goes in with its own colours, in as many marks as it has.
import {
    boxFromDrag, copyMarks, fitMarks, freshId, markBox, marksBox,
    type Box, type Mark, type MarkStyle, type PathMark, type PathNode, type Pt, type ShapeDoc,
} from './shapeModel';
import { parsePathData, parseShapeSvg, type Measure } from './shapeSvg';

export interface Preset {
    /** Its own among all the groups. */
    id: string;
    name: string;
    /** One outline, as a path's `d`, in any size. It's drawn in the colours in use. */
    d?: string;
    /** Or an SVG file's text, drawn as it was saved. */
    svg?: string;
}
export interface PresetGroup {
    /** The heading over its shapes; none, no heading. */
    name?: string;
    shapes: Preset[];
}

export const Presets: Preset[] = [
    { id: 'heart', name: 'Heart', d: 'M50 100C20 75 0 55 0 30C0 12 13 0 28 0C38 0 46 6 50 15C54 6 62 0 72 0C87 0 100 12 100 30C100 55 80 75 50 100Z' },
    { id: 'speech', name: 'Speech bubble', d: 'M15 0H85C93 0 100 7 100 15V60C100 68 93 75 85 75H45L20 100L25 75H15C7 75 0 68 0 60V15C0 7 7 0 15 0Z' },
    { id: 'cloud', name: 'Cloud', d: 'M25 85C10 85 0 74 0 62C0 50 9 41 20 40C20 22 34 10 50 10C65 10 76 19 80 32C92 34 100 45 100 58C100 73 89 85 75 85Z' },
    { id: 'arrow-right', name: 'Arrow pointing right', d: 'M0 30H60V5L100 50L60 95V70H0Z' },
    { id: 'arrow-left', name: 'Arrow pointing left', d: 'M100 30H40V5L0 50L40 95V70H100Z' },
    { id: 'arrow-up', name: 'Arrow pointing up', d: 'M30 100V40H5L50 0L95 40H70V100Z' },
    { id: 'arrow-down', name: 'Arrow pointing down', d: 'M30 0V60H5L50 100L95 60H70V0Z' },
    { id: 'arrow-both', name: 'Arrow both ways', d: 'M0 50L25 10V32H75V10L100 50L75 90V68H25V90Z' },
    { id: 'cross', name: 'Plus', d: 'M35 0H65V35H100V65H65V100H35V65H0V35H35Z' },
    { id: 'lightning', name: 'Lightning', d: 'M60 0L15 55H45L35 100L85 40H55L70 0Z' },
    { id: 'drop', name: 'Drop', d: 'M50 0C65 25 85 45 85 65C85 85 69 100 50 100C31 100 15 85 15 65C15 45 35 25 50 0Z' },
    { id: 'moon', name: 'Moon', d: 'M65 0C35 5 15 25 15 50C15 75 35 95 65 100C50 85 42 68 42 50C42 32 50 15 65 0Z' },
];

/** What the editor offers when the page gives no list. */
export const DefaultPresetGroups: PresetGroup[] = [{ shapes: Presets }];

/** A ready-made shape, read: its marks as they were drawn, and the box they fill. */
export interface PresetDrawing { marks: Mark[]; defs?: string; box: Box; ownColours: boolean }

/**
 * Reads a ready-made shape; null when it can't go into another drawing. That's a file that isn't a drawing, or one
 * with a style sheet: its rules would reach the marks around it.
 */
export function readPreset(preset: Preset, measure?: Measure): PresetDrawing | null {
    if (preset.svg !== undefined) {
        const { marks, defs } = parseShapeSvg(preset.svg, measure).doc;
        if (!marks.length || /<style\b/i.test(`${defs ?? ''}${marks.map(m => m.kind === 'locked' ? m.markup : '').join('')}`)) return null;
        return { marks, defs, box: marksBox(marks), ownColours: true };
    }
    const outlines = parsePathData(preset.d ?? '')?.map(o => o.nodes).filter(nodes => nodes.length > 1);
    if (!outlines?.length) return null;
    const [nodes, ...more] = outlines;
    const mark: PathMark = { id: 'm1', kind: 'path', fill: null, stroke: null, width: 0, dash: 'solid', opacity: 1, nodes, closed: true, ...(more.length ? { more } : {}) };
    return { marks: [mark], box: markBox(mark), ownColours: false };
}

/** The box for a drag from `a` to `b`. `even` keeps the shape's own proportions, as big as the drag's longer way. */
export function presetBox(natural: Box, a: Pt, b: Pt, options: { even?: boolean; fromCentre?: boolean } = {}): Box {
    let end = b;
    if (options.even && natural.w && natural.h) {
        const dx = b.x - a.x, dy = b.y - a.y;
        const scale = Math.max(Math.abs(dx) / natural.w, Math.abs(dy) / natural.h);
        end = { x: a.x + (dx < 0 ? -1 : 1) * natural.w * scale, y: a.y + (dy < 0 ? -1 : 1) * natural.h * scale };
    }
    return boxFromDrag(a, end, { fromCentre: options.fromCentre });
}

/** A saved drawing's gradients and so on, under names nothing in `doc` has, or two drawings' would be mixed up. */
function renameDefs(marks: Mark[], defs: string, doc: ShapeDoc): { marks: Mark[]; defs: string } {
    const here = `${doc.defs ?? ''}${doc.marks.map(m => m.kind === 'locked' ? m.markup : '').join('')}`;
    let n = 1;
    while (here.includes(`="p${n}-`)) n++;
    const names = new Set([...`${defs}${marks.map(m => m.kind === 'locked' ? m.markup : '').join('')}`.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
    const rename = (text: string) => text
        .replace(/(\sid=")([^"]+)"/g, (_, before, name) => `${before}p${n}-${name}"`)
        .replace(/url\((["']|&quot;)?#([^)"'&]+)\1?\)/g, (all, _quote, name) => names.has(name) ? `url(#p${n}-${name})` : all)
        .replace(/(href=")#([^"]+)"/g, (all, before, name) => names.has(name) ? `${before}#p${n}-${name}"` : all);
    return { marks: marks.map(m => m.kind === 'locked' ? { ...m, markup: rename(m.markup) } : m), defs: rename(defs) };
}

/** The marks a ready-made shape makes in `box`, ready to go on top of `doc`, and any gradients they need. */
export function placePreset(drawing: PresetDrawing, box: Box, pen: MarkStyle, doc: ShapeDoc): { marks: Mark[]; defs?: string } {
    const { box: from, ownColours } = drawing;
    let { marks, defs } = drawing;
    if (ownColours && (defs || marks.some(m => m.kind === 'locked'))) ({ marks, defs } = renameDefs(marks, defs ?? '', doc));
    marks = fitMarks(marks, from, box);
    if (!ownColours) marks = marks.map(m => ({ ...m, ...pen }));
    else {
        // Its lines get thicker and thinner with it, so it looks like its picture at any size.
        const scale = Math.sqrt((from.w ? box.w / from.w : 1) * (from.h ? box.h / from.h : 1));
        marks = marks.map(m => m.stroke ? { ...m, width: Math.max(0.1, Math.round(m.width * scale * 10) / 10) } : m);
    }
    const groups = doc.marks.map(m => m.group ?? '').filter(Boolean);
    marks = copyMarks(marks, doc.marks.map(m => m.id), groups, { x: 0, y: 0 });
    if (marks.length > 1) {
        const group = freshId(groups, 'g');
        marks = marks.map(m => ({ ...m, group }));
    }
    return { marks, ...(defs ? { defs } : {}) };
}

/** The points of one of our own, stretched to fill `box` exactly. An unknown id is the first one. */
export function presetNodes(id: string, box: Box): PathNode[] {
    const drawing = readPreset(Presets.find(p => p.id === id) ?? Presets[0])!;
    return (fitMarks(drawing.marks, drawing.box, box)[0] as PathMark).nodes;
}
