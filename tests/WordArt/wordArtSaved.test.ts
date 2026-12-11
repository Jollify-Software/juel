// Word art part 7 (WORD-ART-PLAN.md WA1, "pictures compared against saved ones"): every shape of §3 and every finish,
// drawn with the test font, must give exactly the picture saved in `saved/`. A change to how Word art draws shows up
// here as a changed picture; when it is meant, look at the new pictures and save them again:
//   WORD_ART_SAVE=1 npx jest tests/WordArt/wordArtSaved   (PowerShell: $env:WORD_ART_SAVE=1; npx jest …)
import * as fs from 'fs';
import * as path from 'path';
import { renderWordArt, WordArtShapes, type WordArtFont, type WordArtRecipe } from '../../src/Visualization/WordArt/wordArt';

// The same fake font as wordArt.test.ts: boxes, a round "O" and an "8" with a hole.
const boxGlyph = 'M0,0L500,0L500,700L0,700Z';
const roundGlyph = 'M250,0Q500,0 500,350Q500,700 250,700C100,700 0,550 0,350Q0,0 250,0Z';
const holedGlyph = 'M0,0L500,0L500,700L0,700ZM100,100L100,600L400,600L400,100Z';
const font: WordArtFont = {
    unitsPerEm: 1000, ascender: 800, descender: -200,
    shape: text => [...text].map(ch => ({ path: ch === ' ' ? '' : ch === 'O' ? roundGlyph : ch === '8' ? holedGlyph : boxGlyph, advance: 600 })),
};
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==';
const recipe = (over: Partial<WordArtRecipe> = {}): WordArtRecipe =>
    ({ lines: ['Summer Fair', 'OPEN 8'], font: 'Lato', shape: 'straight', amount: 0.5, fill: '#c0392b', outline: { colour: '#222', width: 0.02 }, ...over });

const cards: [string, WordArtRecipe][] = [
    ...WordArtShapes.map(shape => [`shape-${shape}`, recipe({ shape })] as [string, WordArtRecipe]),
    ['finish-gradient', recipe({ gradient: { to: 'gold', angle: 90 } })],
    ['finish-stripes', recipe({ stripes: { colour: 'white', width: 0.05, angle: 30 } })],
    ['finish-picture', recipe({ picture: { href: png } })],
    ['finish-second-outline', recipe({ secondOutline: { colour: 'gold', width: 0.04 } })],
    ['finish-shadow-hard', recipe({ shadow: { kind: 'hard', colour: '#333', x: 0.06, y: 0.06 } })],
    ['finish-shadow-block', recipe({ shadow: { kind: 'block', colour: '#333', x: 0.1, y: 0.1 } })],
    ['finish-shadow-soft', recipe({ shadow: { kind: 'soft', colour: '#000', x: 0.06, y: 0.08 } })],
    ['finish-glow', recipe({ glow: { colour: 'yellow', size: 0.1 } })],
    ['finish-edge', recipe({ edge: { colour: '#7a1f16', depth: 0.08, angle: 45 } })],
    ['finish-all', recipe({ shape: 'arch-up', gradient: { to: 'gold', angle: 45 }, stripes: { colour: 'white', width: 0.04, angle: -45 },
        picture: { href: png }, secondOutline: { colour: 'white', width: 0.03 }, shadow: { kind: 'soft', colour: '#000', x: 0.05, y: 0.05 },
        glow: { colour: 'pink', size: 0.05 }, edge: { colour: '#400', depth: 0.04, angle: 90 } })],
];

const saved = path.join(__dirname, 'saved');
const save = !!process.env.WORD_ART_SAVE;

describe('word art pictures compared against saved ones', () => {
    test('every shape and every finish has a saved picture', () => {
        const names = new Set(cards.map(([name]) => `${name}.svg`));
        expect(names.size).toBe(cards.length);
        if (!save) expect(fs.readdirSync(saved).filter(f => f.endsWith('.svg')).sort()).toEqual([...names].sort());
    });

    test.each(cards)('%s draws as saved', (name, r) => {
        const svg = renderWordArt(r, font);
        const file = path.join(saved, `${name}.svg`);
        if (save) fs.writeFileSync(file, svg + '\n');
        expect(fs.existsSync(file)).toBe(true);
        expect(svg + '\n').toBe(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'));
    });
});
