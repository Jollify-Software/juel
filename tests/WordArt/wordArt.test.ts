// Word art part 1 (WORD-ART-PLAN.md WA1): a closed outline in, a closed outline out, per shape; the recipe read back
// unchanged. The font is a fake: every letter a 500 × 700 box (or an "O" with curves), 600 wide, 1000 to the em.
import { bendContours, layoutLetters, layoutWords, pathContours, readWordArt, renderWordArt, simplifyContour, WordArtShapes,
    type WordArtFont, type WordArtRecipe } from '../../src/Visualization/WordArt/wordArt';

const boxGlyph = 'M0,0L500,0L500,700L0,700Z';
const roundGlyph = 'M250,0Q500,0 500,350Q500,700 250,700C100,700 0,550 0,350Q0,0 250,0Z';
const holedGlyph = 'M0,0L500,0L500,700L0,700ZM100,100L100,600L400,600L400,100Z';
const font: WordArtFont = {
    unitsPerEm: 1000, ascender: 800, descender: -200,
    shape: text => [...text].map(ch => ({ path: ch === ' ' ? '' : ch === 'O' ? roundGlyph : ch === '8' ? holedGlyph : boxGlyph, advance: 600 })),
};
const recipe = (over: Partial<WordArtRecipe> = {}): WordArtRecipe => ({ lines: ['Summer Fair'], font: 'Lato', shape: 'straight', amount: 0.5, fill: '#c0392b', ...over });
const centreY = (c: [number, number][]) => c.reduce((s, p) => s + p[1], 0) / c.length;
const centreX = (c: [number, number][]) => c.reduce((s, p) => s + p[0], 0) / c.length;
const width = (c: [number, number][]) => Math.max(...c.map(p => p[0])) - Math.min(...c.map(p => p[0]));
const height = (c: [number, number][]) => Math.max(...c.map(p => p[1])) - Math.min(...c.map(p => p[1]));
// Every letter's outline, in order (WA7b: a path per letter).
const pathOf = (svg: string) => [...svg.matchAll(/<path\b[^>]*\sd="([^"]*)"/g)].map(m => m[1]).join('');

describe('word art outlines', () => {
    test('a path is read into closed outlines, curves split into pieces', () => {
        expect(pathContours(boxGlyph)).toEqual([[[0, 0], [500, 0], [500, 700], [0, 700]]]);
        const round = pathContours(roundGlyph);
        expect(round).toHaveLength(1);
        expect(round[0].length).toBe(1 + 4 * 12 - 1);
        expect(pathContours('')).toEqual([]);
    });

    test('words are laid out left to right, y down, one outline per letter (spaces have none)', () => {
        const contours = layoutWords(['AB C'], font);
        expect(contours).toHaveLength(3);
        expect(contours[0]).toEqual([[0, 0], [50, 0], [50, -70], [0, -70]]);
        expect(contours[2][0][0]).toBe(180);
    });

    test('a second line sits under the first, centred on it', () => {
        const contours = layoutWords(['AAAA', 'AA'], font);
        expect(contours).toHaveLength(6);
        expect(contours[4][0]).toEqual([60, 100]);
    });

    test.each(WordArtShapes)('%s: a closed outline in, a closed outline out, one per letter', shape => {
        const svg = renderWordArt(recipe({ shape }), font);
        const d = pathOf(svg);
        const outlines = d.split('Z').filter(Boolean);
        expect(outlines).toHaveLength(10);
        for (const o of outlines) expect(o.startsWith('M')).toBe(true);
        expect(d.endsWith('Z')).toBe(true);
        expect(d).not.toMatch(/NaN|Infinity/);
    });

    test('amount 0 is straight, whatever the shape', () => {
        const straight = layoutWords(['ABCDE'], font);
        for (const shape of WordArtShapes) expect(bendContours(straight, shape, 0)).toEqual(straight);
    });

    test('arch up lifts the middle letters above the ends; arch down lowers them', () => {
        const letters = layoutWords(['ABCDE'], font);
        const up = bendContours(letters, 'arch-up', 0.6), down = bendContours(letters, 'arch-down', 0.6);
        expect(centreY(up[2])).toBeLessThan(centreY(up[0]) - 5);
        expect(centreY(up[2])).toBeLessThan(centreY(up[4]) - 5);
        expect(centreY(down[2])).toBeGreaterThan(centreY(down[0]) + 5);
        expect(Math.abs(centreY(up[0]) - centreY(up[4]))).toBeLessThan(0.01);
    });

    test('bulge makes the middle letter taller than the ends', () => {
        const bulged = bendContours(layoutWords(['ABCDE'], font), 'bulge', 1);
        expect(height(bulged[2])).toBeGreaterThan(height(bulged[0]) * 1.2);
    });

    test('pinch makes the middle letter shorter than the ends', () => {
        const pinched = bendContours(layoutWords(['ABCDE'], font), 'pinch', 1);
        expect(height(pinched[2])).toBeLessThan(height(pinched[0]) * 0.85);
    });

    test('slant up raises the last letter above the first; slant down lowers it', () => {
        const letters = layoutWords(['ABCDE'], font);
        const up = bendContours(letters, 'slant-up', 0.5), down = bendContours(letters, 'slant-down', 0.5);
        expect(centreY(up[4])).toBeLessThan(centreY(up[0]) - 20);
        expect(centreY(down[4])).toBeGreaterThan(centreY(down[0]) + 20);
    });

    test('wave lifts the first quarter and drops the third', () => {
        const waved = bendContours(layoutWords(['ABCDEFGH'], font), 'wave', 0.5);
        const flat = layoutWords(['ABCDEFGH'], font);
        expect(centreY(waved[1])).toBeLessThan(centreY(flat[1]) - 5);
        expect(centreY(waved[6])).toBeGreaterThan(centreY(flat[6]) + 5);
    });

    test('circle goes nearly all the way round: the ends close together, below the middle', () => {
        const letters = layoutWords(['ABCDEFGH'], font);
        const round = bendContours(letters, 'circle', 1);
        const all = round.flat(), ratio = height(all) / width(all);
        expect(ratio).toBeGreaterThan(0.8);
        expect(ratio).toBeLessThan(1.25);
        expect(width(all)).toBeLessThan(width(letters.flat()) * 0.75);
        expect(centreY(round[0])).toBeGreaterThan(centreY(round[3]) + 50);
        expect(centreX(round[0])).toBeLessThan(centreX(round[7]));
    });

    test('flag stays still at the pole and waves most at the free end', () => {
        const flat = layoutWords(['ABCDEFGH'], font), flag = bendContours(flat, 'flag', 1);
        const moved = (i: number) => Math.abs(centreY(flag[i]) - centreY(flat[i]));
        expect(moved(6)).toBeGreaterThan(5);
        expect(moved(6)).toBeGreaterThan(2 * moved(1));
    });

    test('fade away: the far letter shorter and narrower than the near one', () => {
        const faded = bendContours(layoutWords(['ABCDE'], font), 'fade-away', 1);
        expect(height(faded[4])).toBeLessThan(height(faded[0]) * 0.8);
        expect(width(faded[4])).toBeLessThan(width(faded[0]) * 0.8);
    });

    test('stairs: each letter higher than the last, every letter level, holes moved with their letter', () => {
        const flat = layoutWords(['A8CDE'], font), climbed = bendContours(flat, 'stairs', 1);
        expect(climbed).toHaveLength(6);
        const outers = [0, 1, 3, 4, 5];
        for (let n = 1; n < outers.length; n++) expect(centreY(climbed[outers[n]])).toBeLessThan(centreY(climbed[outers[n - 1]]) - 5);
        flat.forEach((c, i) => expect(height(climbed[i])).toBeCloseTo(height(c), 6));
        expect(centreY(flat[1]) - centreY(climbed[1])).toBeCloseTo(centreY(flat[2]) - centreY(climbed[2]), 6);
    });

    test('simplifying keeps a box a box and drops points on a straight edge', () => {
        expect(simplifyContour([[0, 0], [5, 0], [10, 0], [10, 10], [0, 10]], 0.2)).toEqual([[0, 0], [10, 0], [10, 10], [0, 10]]);
        const round = layoutWords(['O'], font)[0];
        expect(simplifyContour(round, 0.2).length).toBeLessThan(round.length);
    });
});

describe('word art pictures', () => {
    test('the picture has the words as its title, the fill and the outline', () => {
        const svg = renderWordArt(recipe({ outline: { colour: '#222', width: 0.04 } }), font);
        expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="[-\d. ]+" width="[\d.]+" height="[\d.]+" role="img">/);
        expect(svg).toContain('<title>Summer Fair</title>');
        expect(svg).toContain('fill="#c0392b"');
        expect(svg).toContain('stroke="#222" stroke-width="4"');
    });

    test.each(WordArtShapes)('%s: readWordArt(renderWordArt(r)) gives r', shape => {
        const r = recipe({ shape, lines: ['Hope <Charity> & "Shop"', 'Café'], outline: { colour: 'navy', width: 0.02 } });
        expect(readWordArt(renderWordArt(r, font))).toEqual(r);
    });

    test('no finishes and no outline: one group of the letters\' paths, nothing drawn twice', () => {
        const svg = renderWordArt(recipe(), font);
        expect(svg).not.toContain('<use');
        expect(svg).not.toContain('<defs>');
        expect(svg.match(/<path /g)).toHaveLength(10);
    });

    const viewBox = (svg: string) => /viewBox="([^"]*)"/.exec(svg)![1].split(' ').map(Number);
    // A picture's layers, back to front: each a <g> holding a <use> per letter (WA7b).
    const uses = (svg: string) => svg.match(/<g\b[^>]*>/g) ?? [];

    test('an outline is a layer under the letters, so a letter\'s outline never covers the one beside it', () => {
        const layers = uses(renderWordArt(recipe({ outline: { colour: '#222', width: 0.04 } }), font));
        expect(layers).toHaveLength(2);
        expect(layers[0]).toContain('stroke="#222" stroke-width="4"');
        expect(layers[1]).toBe('<g fill="#c0392b">');
    });

    test('each letter is its own path, and every layer holds every letter, marked with its letter and word (WA7b)', () => {
        const svg = renderWordArt(recipe({ lines: ['Summer Fair', 'OPEN 8'], shape: 'arch-up', outline: { colour: '#222', width: 0.02 },
            shadow: { kind: 'hard', colour: '#333', x: 0.05, y: 0.05 } }), font);
        const id = /<path id="(word-art-\w+)-0"/.exec(svg)![1];
        expect(svg.match(new RegExp(`<path id="${id}-\\d+"`, 'g'))).toHaveLength(15);
        const groups = svg.split(/<g\b[^>]*>/).slice(1).map(g => g.slice(0, g.indexOf('</g>')));
        expect(groups).toHaveLength(3);
        for (const g of groups) {
            const marks = [...g.matchAll(/<use href="#[^"]+-(\d+)" data-letter="(\d+)"\/>/g)].map(m => [Number(m[1]), Number(m[2])]);
            expect(marks.map(m => m[1])).toEqual([...Array(15).keys()]);
            expect(marks.every(m => m[0] === m[1])).toBe(true);
        }
        // Summer (6) · Fair (4) · OPEN (4) · 8 (1): a space and a new line each start a word. Said once, on each outline.
        expect([...svg.matchAll(/<path id="[^"]+-\d+" data-word="(\d+)"/g)].map(m => Number(m[1]))).toEqual([0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3]);
        expect(layoutLetters(['AB C', 'D'], font).map(l => l.word)).toEqual([0, 0, 1, 2]);
        expect(layoutLetters(['AB C'], font).flatMap(l => l.contours)).toEqual(layoutWords(['AB C'], font));
    });

    test('a gradient runs from the fill to its colour at its angle, across the whole words (not each letter)', () => {
        const svg = renderWordArt(recipe({ gradient: { to: 'gold', angle: 90 } }), font);
        const [, x1, y1, x2, y2] = /<linearGradient id="word-art-\w+-fill" gradientUnits="userSpaceOnUse" x1="([-\d.]+)" y1="([-\d.]+)" x2="([-\d.]+)" y2="([-\d.]+)"><stop offset="0" stop-color="#c0392b"\/><stop offset="1" stop-color="gold"\/>/.exec(svg)!.map(Number);
        // Top to bottom over the letters' box (the picture's box less its padding).
        const box = viewBox(svg);
        expect(x1).toBeCloseTo(x2, 3);
        expect(y1).toBeCloseTo(box[1] + 1, 1);
        expect(y2).toBeCloseTo(box[1] + box[3] - 1, 1);
        const id = /<linearGradient id="([^"]+)"/.exec(svg)![1];
        expect(uses(svg).at(-1)).toContain(`fill="url(#${id})"`);
    });

    test('stripes are a layer of turned stripes over the letters, over a gradient too', () => {
        const svg = renderWordArt(recipe({ gradient: { to: 'gold', angle: 0 }, outline: { colour: '#222', width: 0.02 }, stripes: { colour: 'white', width: 0.05, angle: 30 } }), font);
        expect(svg).toMatch(/<pattern id="(word-art-\w+)-stripes" patternUnits="userSpaceOnUse" width="10" height="10" patternTransform="rotate\(30\)"><rect width="5" height="10" fill="white"\/><\/pattern>/);
        const layers = uses(svg), id = /<pattern id="([^"]+)"/.exec(svg)![1];
        expect(layers).toHaveLength(3);
        expect(layers[0]).toContain('stroke="#222"');
        expect(layers[1]).toMatch(/fill="url\(#word-art-\w+-fill\)"/);
        expect(layers[2]).toBe(`<g fill="url(#${id})">`);
    });

    test('a second outline is drawn behind the first, wider by twice its width', () => {
        const svg = renderWordArt(recipe({ outline: { colour: '#222', width: 0.04 }, secondOutline: { colour: 'white', width: 0.05 } }), font);
        const layers = uses(svg);
        expect(layers).toHaveLength(3);
        expect(layers[0]).toContain('stroke="white" stroke-width="14"');
        expect(layers[1]).toContain('stroke="#222" stroke-width="4"');
        expect(layers[2]).toBe('<g fill="#c0392b">');
    });

    test('a hard shadow is one copy at its offset, and the picture grows to hold it', () => {
        const plain = viewBox(renderWordArt(recipe(), font));
        const svg = renderWordArt(recipe({ shadow: { kind: 'hard', colour: '#333', x: 0.1, y: 0.1 } }), font);
        const layers = uses(svg);
        expect(layers).toHaveLength(2);
        expect(layers[0]).toContain('transform="translate(10 10)"');
        expect(layers[0]).toContain('fill="#333"');
        const shadowed = viewBox(svg);
        expect(shadowed[0]).toBeCloseTo(plain[0], 1);
        expect(shadowed[2]).toBeCloseTo(plain[2] + 10, 1);
        expect(shadowed[3]).toBeCloseTo(plain[3] + 10, 1);
    });

    test('a block shadow is a solid run of copies out to its offset, farthest first', () => {
        const svg = renderWordArt(recipe({ shadow: { kind: 'block', colour: '#333', x: 0.08, y: -0.04 } }), font);
        const layers = uses(svg);
        expect(layers).toHaveLength(9);
        expect(layers[0]).toContain('translate(8 -4)');
        expect(layers[7]).toContain('translate(1 -0.5)');
    });

    test('a soft shadow and a glow are faint copies spreading out, never a filter (print keeps them sharp)', () => {
        const soft = renderWordArt(recipe({ shadow: { kind: 'soft', colour: '#000', x: 0.06, y: 0.08 } }), font);
        const glow = renderWordArt(recipe({ glow: { colour: 'yellow', size: 0.1 } }), font);
        for (const svg of [soft, glow]) {
            const layers = uses(svg);
            expect(layers).toHaveLength(6);
            expect(layers.slice(0, 5).every(l => l.includes('opacity="0.2"'))).toBe(true);
            const widths = layers.slice(0, 5).map(l => Number(/stroke-width="([\d.]+)"/.exec(l)![1]));
            expect(widths).toEqual([...widths].sort((a, b) => b - a));
            expect(svg).not.toMatch(/<filter|filter=/);
        }
        expect(viewBox(glow)[2]).toBeCloseTo(viewBox(renderWordArt(recipe(), font))[2] + 20, 1);
    });

    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==';

    test('a picture fill covers the letters over the fill colour, and is saved once', () => {
        const svg = renderWordArt(recipe({ gradient: { to: 'gold', angle: 0 }, picture: { href: png }, stripes: { colour: 'white', width: 0.05, angle: 0 } }), font);
        const id = /<pattern id="(word-art-\w+)-picture" patternUnits="userSpaceOnUse"/.exec(svg)![1];
        expect(svg).toMatch(new RegExp(`<image id="${id}-picture-image" href="${png.replace(/[+/]/g, '\\$&')}" x="0" y="0" width="[\\d.]+" height="[\\d.]+" preserveAspectRatio="xMidYMid slice"/>`));
        // The pattern's tile starts at the letters' box; its image at the tile's own corner, so it covers every line.
        expect(svg).toMatch(new RegExp(`<pattern id="${id}-picture" patternUnits="userSpaceOnUse" x="${viewBox(svg)[0] + 1}" y="${viewBox(svg)[1] + 1}"`));
        const layers = uses(svg);
        // Back to front: the letters (gradient), the picture, the stripes.
        expect(layers.at(-3)).toContain(`fill="url(#${id}-fill)"`);
        expect(layers.at(-2)).toBe(`<g fill="url(#${id}-picture)">`);
        expect(layers.at(-1)).toContain('-stripes)');
        expect(svg.split(png)).toHaveLength(2);
        expect(readWordArt(svg)!.picture).toEqual({ href: png });
    });

    test('a 3D edge is a solid run of copies going back at its angle, in front of the shadow', () => {
        const svg = renderWordArt(recipe({ edge: { colour: '#7a1f16', depth: 0.06, angle: 90 }, shadow: { kind: 'hard', colour: '#000', x: 0.1, y: 0.1 } }), font);
        const layers = uses(svg);
        expect(layers).toHaveLength(1 + 6 + 1);
        expect(layers[0]).toContain('fill="#000"');
        expect(layers[1]).toContain('fill="#7a1f16"');
        expect(layers[1]).toContain('translate(0 6)');
        expect(layers[6]).toContain('translate(0 1)');
        const plain = viewBox(renderWordArt(recipe(), font)), deep = viewBox(renderWordArt(recipe({ edge: { colour: '#000', depth: 0.3, angle: 180 } }), font));
        expect(deep[0]).toBeCloseTo(plain[0] - 30, 1);
        expect(deep[2]).toBeCloseTo(plain[2] + 30, 1);
    });

    test('a damaged picture fill reads as null', () => {
        const svg = renderWordArt(recipe({ picture: { href: png } }), font);
        expect(readWordArt(svg.replace(/<image [^>]*\/>/, ''))).toBeNull();
    });

    test('every finish together reads back unchanged', () => {
        const r = recipe({ shape: 'flag', outline: { colour: 'navy', width: 0.02 }, gradient: { to: 'gold', angle: 45 },
            secondOutline: { colour: 'white', width: 0.03 }, stripes: { colour: 'red', width: 0.04, angle: -45 }, shadow: { kind: 'block', colour: '#111', x: 0.05, y: 0.05 }, glow: { colour: 'pink', size: 0.05 },
            picture: { href: png }, edge: { colour: '#400', depth: 0.04, angle: 45 } });
        const svg = renderWordArt(r, font);
        expect(readWordArt(svg)).toEqual(r);
        expect(svg).not.toMatch(/NaN|Infinity/);
    });

    test('any other picture, or a damaged recipe, reads as null', () => {
        expect(readWordArt('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L1 1Z"/></svg>')).toBeNull();
        const svg = renderWordArt(recipe(), font);
        expect(readWordArt(svg.replace('&quot;shape&quot;:&quot;straight&quot;', '&quot;shape&quot;:&quot;spiral&quot;'))).toBeNull();
        expect(readWordArt(svg.replace('{', '{{'))).toBeNull();
    });
});
