// Word art (WORD-ART-PLAN.md §4, WA1): words drawn as outlines, bent into a shape, saved as an SVG picture that
// needs no font and carries its recipe. Pure functions, no page needed.
//
// The host gives the glyph outlines (`WordArtFont`): the Jollify app shapes the words with HarfBuzz (WA0: true
// outlines; a WOFF2 decoded first) and passes each glyph's path in font units, y up, as HarfBuzz's `glyphToPath`
// writes it. Bending follows §4: every curve is split into short pieces, then each point is moved by the shape's
// rule (letters stretch with the bend), then each outline is simplified (WA0: a must, 1/500 em).
//
// Part 1 (night 44): the outline pipeline, the shapes Straight, Arch up, Arch down and Bulge, a fill and an
// outline, and the recipe read back. Part 2: Pinch, Slant up, Slant down, Wave. Part 3: Circle, Flag, Stairs, Fade
// away, which completes §3's gallery of shapes. Part 4: the finishes a gradient, a second outline, a shadow (hard, long
// block, soft) and a glow, all drawn as shapes rather than SVG filters (WA0: a filter turns into a picture in print).
// Part 5: stripes over the fill. Part 6: a picture fill and a 3D edge, which complete §3's finishes.

/** The shapes: §3's gallery. */
export const WordArtShapes = ['straight', 'arch-up', 'arch-down', 'circle', 'wave', 'flag', 'slant-up', 'slant-down',
    'bulge', 'pinch', 'fade-away', 'stairs'] as const;
export type WordArtShape = typeof WordArtShapes[number];

/** What makes a Word art: saved in the picture, so Edit reopens it as words. */
export interface WordArtRecipe {
    /** One or more lines of words. */
    lines: string[];
    /** The font family's name, as the font lists show it. */
    font: string;
    shape: WordArtShape;
    /** How much of the shape, 0 (straight) to 1 (the most: an arch of half a circle, a circle all the way round but a
     *  twelfth, a bulge of double height, a pinch to half, the far end of a fade away half as tall). */
    amount: number;
    /** The fill colour (any SVG colour). */
    fill: string;
    /** An outline round the letters, if any. Width in ems (0.02 is a fine line). */
    outline?: { colour: string; width: number };
    /** A gradient fill: from `fill` to `to`, at `angle` degrees (0: left to right, 90: top to bottom). */
    gradient?: { to: string; angle: number };
    /** Stripes of `colour` over the fill, each stripe and each gap `width` ems wide, at `angle` degrees (0: upright). */
    stripes?: { colour: string; width: number; angle: number };
    /** A picture filling the letters, over the fill colour (which shows through where the picture is clear): it covers
     *  the words' box, cropped to keep its shape. `href` should be the picture itself as a `data:` address: a Word art is
     *  shown as a picture, and a picture can't fetch another file. Saved once in the picture, not again in the recipe. */
    picture?: { href: string };
    /** A 3D edge: the letters `depth` ems deep, going back at `angle` degrees (0: to the right, 90: down), in `colour`. */
    edge?: { colour: string; depth: number; angle: number };
    /** A second outline, outside the first. Width in ems, beyond the first. */
    secondOutline?: { colour: string; width: number };
    /** A shadow, `x` and `y` its offset in ems: `hard` one copy, `block` a solid run of copies out to the offset (a
     *  long block shadow), `soft` copies spreading out with falling strength. */
    shadow?: { kind: WordArtShadow; colour: string; x: number; y: number };
    /** A glow round the letters, `size` in ems: copies spreading out with falling strength. */
    glow?: { colour: string; size: number };
}

export const WordArtShadows = ['hard', 'block', 'soft'] as const;
export type WordArtShadow = typeof WordArtShadows[number];

/** One glyph as shaped: its outline (SVG path, font units, y up) and where it sits. */
export interface WordArtGlyph {
    path: string;
    /** How far the pen moves after it. */
    advance: number;
    /** Offsets from the pen (kerning marks, joined scripts). */
    dx?: number;
    dy?: number;
}

/** The host's font: its metrics and a shaper (HarfBuzz in the app; a fake in tests). */
export interface WordArtFont {
    unitsPerEm: number;
    ascender: number;
    /** Below the baseline: negative, as fonts give it. */
    descender: number;
    shape(text: string): WordArtGlyph[];
}

type Point = [number, number];
/** One closed outline: its points after curves are split. */
type Contour = Point[];

/** Each em is drawn this many units wide in the picture. */
const EmSize = 100;
/** Pieces each curve is split into before bending (WA0). */
const CurvePieces = 12;
/** How far a simplified outline may stray, in ems (WA0: 1/500 em). */
const Tolerance = 1 / 500;

/** An SVG path's outlines (absolute M, L, Q, C, Z, as HarfBuzz writes them), curves split into straight pieces. */
export function pathContours(d: string): Contour[] {
    const tokens = d.match(/[MLQCZmlqcz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? [];
    const contours: Contour[] = [];
    let current: Contour | null = null;
    let pen: Point = [0, 0];
    let i = 0;
    const num = () => Number(tokens[i++]);
    let command = '';
    while (i < tokens.length) {
        if (/^[A-Za-z]$/.test(tokens[i])) command = tokens[i++].toUpperCase();
        if (command === 'Z') {
            if (current && current.length > 1) contours.push(current);
            current = null;
            continue;
        }
        if (command === 'M') {
            if (current && current.length > 1) contours.push(current);
            pen = [num(), num()];
            current = [pen];
            command = 'L';
        } else if (command === 'L') {
            pen = [num(), num()];
            current?.push(pen);
        } else if (command === 'Q') {
            const c: Point = [num(), num()], end: Point = [num(), num()], from = pen;
            for (let k = 1; k <= CurvePieces; k++) {
                const t = k / CurvePieces, s = 1 - t;
                current?.push([s * s * from[0] + 2 * s * t * c[0] + t * t * end[0], s * s * from[1] + 2 * s * t * c[1] + t * t * end[1]]);
            }
            pen = end;
        } else if (command === 'C') {
            const c1: Point = [num(), num()], c2: Point = [num(), num()], end: Point = [num(), num()], from = pen;
            for (let k = 1; k <= CurvePieces; k++) {
                const t = k / CurvePieces, s = 1 - t;
                const a = s * s * s, b = 3 * s * s * t, c = 3 * s * t * t, e = t * t * t;
                current?.push([a * from[0] + b * c1[0] + c * c2[0] + e * end[0], a * from[1] + b * c1[1] + c * c2[1] + e * end[1]]);
            }
            pen = end;
        } else {
            i++; // a command we don't read: skip its number
        }
    }
    if (current && current.length > 1) contours.push(current);
    // A closing point equal to the first is dropped (Z closes it).
    for (const c of contours) {
        const [a, b] = [c[0], c[c.length - 1]];
        if (c.length > 2 && a[0] === b[0] && a[1] === b[1]) c.pop();
    }
    return contours;
}

/** The words laid out as outlines in picture units, y down: each line under the last, centred on the widest. */
export function layoutWords(lines: string[], font: WordArtFont): Contour[] {
    return layoutLetters(lines, font).flatMap(l => l.contours);
}

/** One letter as laid out (WA7b): its outlines, and the word it is in, counted from 0 across every line. */
export interface WordArtLetter { contours: Contour[]; word: number }

/**
 * The words laid out letter by letter (as {@link layoutWords}, which is all their outlines together): a glyph with no
 * outline (a space) ends a word, and so does a line's end. Letters with no outline aren't listed.
 */
export function layoutLetters(lines: string[], font: WordArtFont): WordArtLetter[] {
    const scale = EmSize / font.unitsPerEm;
    const lineHeight = (font.ascender - font.descender) * scale;
    let word = 0, inWord = false;
    const laid = lines.map(line => {
        let x = 0;
        const letters: WordArtLetter[] = [];
        for (const glyph of font.shape(line)) {
            const ox = x + (glyph.dx ?? 0), oy = glyph.dy ?? 0;
            const contours = pathContours(glyph.path).map(c => c.map(([px, py]) => [(ox + px) * scale + 0, -(oy + py) * scale + 0] as Point));
            if (contours.length) { letters.push({ contours, word }); inWord = true; }
            else if (inWord) { word++; inWord = false; }
            x += glyph.advance;
        }
        if (inWord) { word++; inWord = false; }
        return { letters, width: x * scale };
    });
    const widest = Math.max(0, ...laid.map(l => l.width));
    return laid.flatMap((l, n) => {
        const shift = (widest - l.width) / 2, down = n * lineHeight;
        return l.letters.map(letter => ({ ...letter, contours: letter.contours.map(c => c.map(([x, y]) => [x + shift, y + down] as Point)) }));
    });
}

interface Box { x0: number; y0: number; x1: number; y1: number }

function boxOf(contours: Contour[]): Box {
    const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const c of contours) for (const [x, y] of c) {
        box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x);
        box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y);
    }
    return Number.isFinite(box.x0) ? box : { x0: 0, y0: 0, x1: 0, y1: 0 };
}

/** The outlines bent into a shape; `amount` 0 leaves them straight. */
export function bendContours(contours: Contour[], shape: WordArtShape, amount: number): Contour[] {
    const a = Math.min(1, Math.max(0, Number.isFinite(amount) ? amount : 0));
    if (shape === 'straight' || a === 0 || !contours.length) return contours.map(c => c.slice());
    const { x0, y0, x1, y1 } = boxOf(contours);
    const width = x1 - x0 || 1, cx = (x0 + x1) / 2, middle = (y0 + y1) / 2;
    let move: (p: Point) => Point;
    if (shape === 'stairs') return stairs(contours, a, width, y1 - y0, x0);
    if (shape === 'arch-up' || shape === 'arch-down' || shape === 'circle') {
        // A circle is an arch up that goes further round: at 1, all the way but a twelfth, so the ends don't meet.
        const span = shape === 'circle' ? a * 2 * Math.PI * 11 / 12 : a * Math.PI, radius = width / span;
        move = shape !== 'arch-down'
            // A rainbow: the circle's centre below the words; the bottom of the words on it, the rest outward.
            ? ([x, y]) => { const t = ((x - x0) / width - 0.5) * span, r = radius + (y1 - y); return [cx + r * Math.sin(t), y1 + radius - r * Math.cos(t)]; }
            // A smile: the centre above; the top of the words on the circle, the rest outward.
            : ([x, y]) => { const t = ((x - x0) / width - 0.5) * span, r = radius + (y - y0); return [cx + r * Math.sin(t), y0 - radius + r * Math.cos(t)]; };
    } else if (shape === 'bulge' || shape === 'pinch') {
        // Bulge: taller in the middle, the height scaled by a sine across the width. Pinch: shorter there (to half).
        const k = shape === 'bulge' ? a : -a / 2;
        move = ([x, y]) => [x, middle + (y - middle) * (1 + k * Math.sin(Math.PI * (x - x0) / width))];
    } else if (shape === 'slant-up' || shape === 'slant-down') {
        // Slant: each point raised (or lowered) by how far along it is; letters keep upright sides. 1: half the width.
        const rise = (shape === 'slant-up' ? -1 : 1) * a * width / 2;
        move = ([x, y]) => [x, y + rise * ((x - x0) / width - 0.5)];
    } else if (shape === 'fade-away') {
        // Fade away: the words seen in perspective, going away to the right. A true perspective (projective) map, so
        // the near letters are wider and the far ones narrower as well as shorter; 1: the far end half as tall.
        move = ([x, y]) => {
            const t = (x - x0) / width, w = 1 + a * t;
            return [x0 + width * (1 + a) * t / w, middle + (y - middle) / w];
        };
    } else if (shape === 'flag') {
        // Flag: two waves, still at the left (the pole) and growing to the right (the free end); 1: as high as the
        // letters there.
        const height = y1 - y0;
        move = ([x, y]) => { const t = (x - x0) / width; return [x, y - a * height * t * Math.sin(4 * Math.PI * t)]; };
    } else {
        // Wave: one full wave across the width, up then down; 1: as high as the letters.
        const height = y1 - y0;
        move = ([x, y]) => [x, y - a * height * Math.sin(2 * Math.PI * (x - x0) / width)];
    }
    return contours.map(c => c.map(move));
}

/** Stairs: each letter lifted whole by how far along it is, so the words climb in level steps; 1: the last letter a
 *  whole letter-height above the first. A letter's holes (the inside of an O) move with the outline that holds them. */
function stairs(contours: Contour[], a: number, width: number, height: number, x0: number): Contour[] {
    const boxes = contours.map(c => boxOf([c]));
    const area = (b: Box) => (b.x1 - b.x0) * (b.y1 - b.y0);
    const holds = (o: Box, i: Box) => o.x0 <= i.x0 && o.y0 <= i.y0 && o.x1 >= i.x1 && o.y1 >= i.y1;
    return contours.map((c, n) => {
        // The biggest outline whose box holds this one's: itself, unless it is a hole.
        let owner = boxes[n];
        for (const b of boxes) if (area(b) > area(owner) && holds(b, boxes[n])) owner = b;
        const lift = a * height * (((owner.x0 + owner.x1) / 2 - x0) / width - 0.5);
        return c.map(([x, y]) => [x, y - lift] as Point);
    });
}

/** Ramer–Douglas–Peucker on one closed outline: the fewest points within `tolerance` of it. */
export function simplifyContour(contour: Contour, tolerance: number): Contour {
    if (contour.length <= 3) return contour.slice();
    // Split the ring at its first point and the point farthest from it, simplify both halves.
    let far = 1, farthest = -1;
    for (let i = 1; i < contour.length; i++) {
        const d = Math.hypot(contour[i][0] - contour[0][0], contour[i][1] - contour[0][1]);
        if (d > farthest) { farthest = d; far = i; }
    }
    const first = rdp(contour.slice(0, far + 1), tolerance);
    const second = rdp([...contour.slice(far), contour[0]], tolerance);
    return [...first.slice(0, -1), ...second.slice(0, -1)];
}

function rdp(points: Point[], tolerance: number): Point[] {
    if (points.length <= 2) return points;
    const [ax, ay] = points[0], [bx, by] = points[points.length - 1];
    const length = Math.hypot(bx - ax, by - ay);
    let index = 0, distance = 0;
    for (let i = 1; i < points.length - 1; i++) {
        const [px, py] = points[i];
        const d = length === 0 ? Math.hypot(px - ax, py - ay) : Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / length;
        if (d > distance) { distance = d; index = i; }
    }
    if (distance <= tolerance) return [points[0], points[points.length - 1]];
    return [...rdp(points.slice(0, index + 1), tolerance).slice(0, -1), ...rdp(points.slice(index), tolerance)];
}

const round = (n: number) => String(Math.round(n * 10) / 10).replace(/^-0$/, '0');
const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unescapeXml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

/** The namespace of the recipe in the picture's `<metadata>`. */
export const WordArtNamespace = 'https://jollify.app/ns/word-art';

/** Copies a soft shadow or a glow is drawn with. */
const SpreadCopies = 5;
/** Each such copy's strength: five together are as strong as 0.67 of the colour where they all overlap. */
const SpreadOpacity = '0.2';
/** What the recipe in the metadata says in place of a picture fill's `href`: the picture is in the `<image>` once. */
const PictureInImage = '#picture';
/** The most copies a block shadow or a 3D edge is drawn with. */
const BlockCopies = 40;

/** A short name for the picture's own parts, from what it draws (so two pictures on one page don't share by chance). */
function shortHash(text: string): string {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
    return (h >>> 0).toString(36);
}

/**
 * The Word art as an SVG picture: the words as its title, the recipe in its metadata, and each letter's outline its
 * own path in `<defs>`, marked `data-word` (from 0). Every layer (glow, shadow, 3D edge, outlines, the letters, a picture,
 * stripes) is a `<g>` of one `<use>` per letter, marked `data-letter` (from 0, line by line), so a presentation can
 * bring the letters or words in one at a time (WA7b) with their shadow and glow; the layers stay back to front across
 * the whole word, so a shadow never falls on the letter before it. With no finish and no outline it is one `<g>` of
 * the letters' paths.
 */
export function renderWordArt(recipe: WordArtRecipe, font: WordArtFont): string {
    const laid = layoutLetters(recipe.lines, font);
    // Bent as one (a shape follows the whole words), then shared out again: bending keeps the outlines in order.
    const bent = bendContours(laid.flatMap(l => l.contours), recipe.shape, recipe.amount);
    let next = 0;
    const letters = laid.map(l => ({
        word: l.word,
        contours: bent.slice(next, next += l.contours.length).map(c => simplifyContour(c, EmSize * Tolerance)).filter(c => c.length >= 3),
    })).filter(l => l.contours.length > 0);
    const contours = letters.flatMap(l => l.contours);
    const stroke = recipe.outline && recipe.outline.width > 0 ? recipe.outline.width * EmSize : 0;
    const second = recipe.secondOutline && recipe.secondOutline.width > 0 ? recipe.secondOutline.width * EmSize : 0;
    // The outermost line's full width (half of it shows outside the letters).
    const outer = stroke + 2 * second;
    const glow = recipe.glow && recipe.glow.size > 0 ? recipe.glow.size * EmSize : 0;
    const shadow = recipe.shadow && WordArtShadows.includes(recipe.shadow.kind) ? recipe.shadow : undefined;
    const sx = shadow ? (shadow.x || 0) * EmSize : 0, sy = shadow ? (shadow.y || 0) * EmSize : 0;
    // A soft shadow spreads by a third of its offset's length.
    const soft = shadow?.kind === 'soft' ? Math.hypot(sx, sy) / 3 : 0;
    const depth = recipe.edge && recipe.edge.depth > 0 ? recipe.edge.depth * EmSize : 0;
    const ea = (recipe.edge?.angle || 0) * Math.PI / 180, ex = depth * Math.cos(ea), ey = depth * Math.sin(ea);
    const box = boxOf(contours), pad = outer / 2 + glow + 1;
    // The shadow's copy reaches its offset, spread by `soft`, and the 3D edge its depth; the picture holds them all.
    const x = box.x0 - pad + Math.min(0, sx - soft, ex), y = box.y0 - pad + Math.min(0, sy - soft, ey);
    const right = box.x1 + pad + Math.max(0, sx + soft, ex), bottom = box.y1 + pad + Math.max(0, sy + soft, ey);
    const w = right - x, h = bottom - y;
    const paths = letters.map(l => l.contours.map(c => `M${c.map(([px, py]) => `${round(px)} ${round(py)}`).join('L')}Z`).join(''));
    const d = paths.join('');
    const word = (n: number) => `data-word="${letters[n].word}"`;
    const words = recipe.lines.join(' ');
    const picture = recipe.picture?.href ? recipe.picture : undefined;
    // A picture fill is saved once, in its <image>; the recipe says where.
    const saved = picture ? { ...recipe, picture: { ...picture, href: PictureInImage } } : recipe;
    const head = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${round(x)} ${round(y)} ${round(w)} ${round(h)}" width="${round(w)}" height="${round(h)}" role="img">`
        + `<title>${escapeXml(words)}</title>`
        + `<metadata><word-art xmlns="${WordArtNamespace}">${escapeXml(JSON.stringify(saved))}</word-art></metadata>`;
    const stripe = recipe.stripes && recipe.stripes.width > 0 ? recipe.stripes.width * EmSize : 0;
    if (!stroke && !second && !glow && !shadow && !recipe.gradient && !stripe && !picture && !depth)
        return `${head}<g fill="${escapeXml(recipe.fill)}" fill-rule="nonzero">${paths.map((p, n) => `<path data-letter="${n}" ${word(n)} d="${p}"/>`).join('')}</g></svg>`;

    // Otherwise each letter's outline is drawn once in <defs>, and each layer (back to front: glow, shadow, 3D edge,
    // second outline, outline, the letters, a picture, stripes) is a <g> of a <use> per letter. Shapes only, no
    // filters, so print keeps them sharp (WA0).
    const id = `word-art-${shortHash(d + JSON.stringify(recipe))}`;
    // A <use> says its letter; its word is on the letter's outline in <defs> (one place, not every layer).
    const refs = paths.map((_, n) => `<use href="#${id}-${n}" data-letter="${n}"/>`).join('');
    const layer = (attributes: string) => `<g${attributes}>${refs}</g>`;
    const use = (paint: string, width: number, extra = '') =>
        layer(` fill="${paint}" stroke="${paint}" stroke-width="${round(width)}" stroke-linejoin="round"${extra}`);
    let defs = paths.map((p, n) => `<path id="${id}-${n}" ${word(n)} d="${p}" fill-rule="nonzero"/>`).join(''), fill = escapeXml(recipe.fill), layers = '';
    if (recipe.gradient) {
        // In the picture's own units across the letters' box (each letter is its own shape: the box's units would
        // start the blend again on every letter).
        const t = (recipe.gradient.angle || 0) * Math.PI / 180, c = Math.cos(t) / 2, s = Math.sin(t) / 2;
        const bw = box.x1 - box.x0, bh = box.y1 - box.y0, cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
        defs += `<linearGradient id="${id}-fill" gradientUnits="userSpaceOnUse" x1="${round(cx - c * bw)}" y1="${round(cy - s * bh)}" x2="${round(cx + c * bw)}" y2="${round(cy + s * bh)}">`
            + `<stop offset="0" stop-color="${fill}"/><stop offset="1" stop-color="${escapeXml(recipe.gradient.to)}"/></linearGradient>`;
        fill = `url(#${id}-fill)`;
    }
    if (glow) {
        const colour = escapeXml(recipe.glow!.colour);
        // Faint copies, widest first: where they overlap near the letters the glow is strongest.
        for (let k = SpreadCopies; k >= 1; k--) layers += use(colour, outer + 2 * glow * k / SpreadCopies, ` opacity="${SpreadOpacity}"`);
    }
    const at = (dx: number, dy: number) => ` transform="translate(${round(dx)} ${round(dy)})"`;
    if (shadow) {
        const colour = escapeXml(shadow.colour);
        if (shadow.kind === 'hard') layers += use(colour, outer, at(sx, sy));
        else if (shadow.kind === 'block') {
            const steps = Math.min(BlockCopies, Math.max(1, Math.ceil(Math.max(Math.abs(sx), Math.abs(sy)))));
            for (let k = steps; k >= 1; k--) layers += use(colour, outer, at(sx * k / steps, sy * k / steps));
        } else {
            for (let k = SpreadCopies; k >= 1; k--) layers += use(colour, outer + 2 * soft * k / SpreadCopies, `${at(sx, sy)} opacity="${SpreadOpacity}"`);
        }
    }
    if (depth) {
        // The letters' sides: a solid run of copies going back from the letters, the farthest first.
        const steps = Math.min(BlockCopies, Math.max(1, Math.ceil(Math.max(Math.abs(ex), Math.abs(ey)))));
        for (let k = steps; k >= 1; k--) layers += use(escapeXml(recipe.edge!.colour), outer, at(ex * k / steps, ey * k / steps));
    }
    if (second) layers += use(escapeXml(recipe.secondOutline!.colour), outer);
    // The outline under every letter, then the letters over it: as one path's stroke under its fill, even where two
    // letters touch.
    if (stroke) layers += use(escapeXml(recipe.outline!.colour), stroke);
    layers += layer(` fill="${fill}"`);
    if (picture) {
        // The picture covers the letters' box (cropped to keep its shape), as a layer over the fill.
        // The pattern's content is placed from its tile's corner, so the image sits at 0 0 (not at the box's corner).
        const bx = round(box.x0), by = round(box.y0), bw = round(box.x1 - box.x0), bh = round(box.y1 - box.y0);
        defs += `<pattern id="${id}-picture" patternUnits="userSpaceOnUse" x="${bx}" y="${by}" width="${bw}" height="${bh}">`
            + `<image id="${id}-picture-image" href="${escapeXml(picture.href)}" x="0" y="0" width="${bw}" height="${bh}" preserveAspectRatio="xMidYMid slice"/></pattern>`;
        layers += layer(` fill="url(#${id}-picture)"`);
    }
    if (stripe) {
        // A layer of stripes on the letters (over a gradient too): a pattern of one stripe and one gap, turned.
        defs += `<pattern id="${id}-stripes" patternUnits="userSpaceOnUse" width="${round(2 * stripe)}" height="${round(2 * stripe)}"`
            + ` patternTransform="rotate(${round(recipe.stripes!.angle || 0)})"><rect width="${round(stripe)}" height="${round(2 * stripe)}" fill="${escapeXml(recipe.stripes!.colour)}"/></pattern>`;
        layers += layer(` fill="url(#${id}-stripes)"`);
    }
    return `${head}<defs>${defs}</defs>${layers}</svg>`;
}

/** The recipe saved in a Word art picture, or null for any other SVG (or a damaged recipe). */
export function readWordArt(svg: string): WordArtRecipe | null {
    const found = /<metadata>\s*<word-art\b[^>]*>([\s\S]*?)<\/word-art>/.exec(svg);
    if (!found) return null;
    let recipe: unknown;
    try { recipe = JSON.parse(unescapeXml(found[1])); } catch { return null; }
    const r = recipe as Partial<WordArtRecipe> | null;
    if (!r || !Array.isArray(r.lines) || !r.lines.every(l => typeof l === 'string') || typeof r.font !== 'string'
        || !WordArtShapes.includes(r.shape as WordArtShape) || typeof r.amount !== 'number' || typeof r.fill !== 'string') return null;
    if (r.picture) {
        if (typeof r.picture !== 'object' || typeof r.picture.href !== 'string') return null;
        if (r.picture.href === PictureInImage) {
            const image = /<image id="[^"]*-picture-image" href="([^"]*)"/.exec(svg);
            if (!image) return null;
            r.picture = { ...r.picture, href: unescapeXml(image[1]) };
        }
    }
    return r as WordArtRecipe;
}
