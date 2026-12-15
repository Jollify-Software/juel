import * as fs from 'fs';
import * as path from 'path';

// Lists for websites (L2): the editable table is how she edits a list's rows on a tablet, so on a touch screen its
// add and remove buttons and its cells are 44 px targets. Lit's ESM doesn't load under jest, so this reads the
// component's source (as the colour presets' test does).
const source = fs.readFileSync(path.join(__dirname, '../../src/Data/Table/Table.ts'), 'utf8');

const coarseBlock = (text: string): string | null => {
    const at = text.indexOf('@media (pointer: coarse)');
    if (at < 0) return null;
    const open = text.indexOf('{', at);
    let depth = 0;
    for (let i = open; i < text.length; i++) {
        if (text[i] === '{') depth++;
        else if (text[i] === '}' && --depth === 0) return text.slice(open + 1, i);
    }
    return null;
};

describe('juel-table on a touch screen', () => {
    test('the add, remove and move-row buttons are 44 px targets', () => {
        const block = coarseBlock(source);
        expect(block).not.toBeNull();
        expect(block!).toMatch(/button\.add,\s*button\.remove,\s*button\.move-row\s*\{[^}]*min-width:\s*44px;[^}]*min-height:\s*44px/);
    });

    test('each cell (a line or a wrapping box) is a 44 px target', () => {
        expect(coarseBlock(source)!).toMatch(/(^|\s)\.cell-input\s*\{[^}]*min-height:\s*44px/);
    });

    test('the touch sizes come after the compact ones, so they win', () => {
        const compact = source.indexOf('min-width: 1.6em; min-height: 1.6em;');
        expect(compact).toBeGreaterThan(-1);
        expect(source.indexOf('@media (pointer: coarse)')).toBeGreaterThan(compact);
    });

    test('control: a table with no touch sizes is caught', () => {
        const without = source.replace('@media (pointer: coarse)', '@media (min-width: 99999px)');
        expect(coarseBlock(without)).toBeNull();
    });
});
