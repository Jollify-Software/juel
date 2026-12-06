import * as fs from 'fs';
import * as path from 'path';

// W10.7 (Kerry, a layout on a tablet): the presets offer a yellow, and are big enough for a finger on a touch screen.
// Lit's ESM doesn't load under jest, so this reads the component's source.
const source = fs.readFileSync(path.join(__dirname, '../../src/Editors/Colour/Colour.ts'), 'utf8');

describe('juel-colour presets', () => {
    test('a yellow is among the built-in presets', () => {
        const presets = /export const ColourPresets = \[([^\]]*)\]/.exec(source);
        expect(presets).not.toBeNull();
        expect(presets![1]).toContain("'#fab005'");
    });

    test('on a touch screen (a coarse pointer) the presets are as big as the swatch', () => {
        const at = source.indexOf('@media (pointer: coarse)');
        expect(at).toBeGreaterThan(-1);
        expect(source.slice(at)).toMatch(/\.preset\s*\{[^}]*--button-width:\s*32px/);
    });
});
