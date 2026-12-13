import { flatOptions, nextActive, optionOfValue } from '../../src/Editors/Select/filterOptions';

// A font list as a juel-select gets it (as in filterOptions.test.ts).
const fonts = [
    { text: 'Used lately', children: [{ text: 'Roboto', value: 'Roboto, sans-serif' }] },
    { text: 'Plain', children: [
        { text: 'Inter', value: 'Inter, sans-serif' },
        { text: 'Roboto', value: 'Roboto, sans-serif' },
    ] },
    { text: 'Georgia', value: 'Georgia, serif' },
];

describe('juel-select as one searchable list (P1 #9)', () => {
    test('flatOptions lists the options in the order shown, each with its group, and no group as a choice', () => {
        expect(flatOptions(fonts).map(o => [o.item.text, o.group?.text])).toEqual([
            ['Roboto', 'Used lately'], ['Inter', 'Plain'], ['Roboto', 'Plain'], ['Georgia', undefined],
        ]);
        expect(flatOptions([])).toEqual([]);
    });

    test('optionOfValue finds the chosen option by its value, and nothing for no value', () => {
        expect(optionOfValue(fonts, 'Inter, sans-serif')?.text).toBe('Inter');
        expect(optionOfValue(fonts, 'Georgia, serif')?.text).toBe('Georgia');
        expect(optionOfValue(fonts, 'Comic Sans')).toBeUndefined();
        expect(optionOfValue(fonts, null)).toBeUndefined();
        expect(optionOfValue([{ text: 'One', value: { id: 1 } }], { id: 1 })?.text).toBe('One');
    });

    test('nextActive moves the highlight one at a time and stops at the ends', () => {
        expect(nextActive(-1, 4, 'ArrowDown')).toBe(0);
        expect(nextActive(0, 4, 'ArrowDown')).toBe(1);
        expect(nextActive(3, 4, 'ArrowDown')).toBe(3);
        expect(nextActive(-1, 4, 'ArrowUp')).toBe(3);
        expect(nextActive(2, 4, 'ArrowUp')).toBe(1);
        expect(nextActive(0, 4, 'ArrowUp')).toBe(0);
        expect(nextActive(2, 4, 'Home')).toBe(0);
        expect(nextActive(0, 4, 'End')).toBe(3);
        expect(nextActive(0, 40, 'PageDown')).toBe(10);
        expect(nextActive(35, 40, 'PageDown')).toBe(39);
        expect(nextActive(5, 40, 'PageUp')).toBe(0);
    });

    test('nextActive with no choices highlights nothing, and ignores keys that do not move', () => {
        expect(nextActive(-1, 0, 'ArrowDown')).toBe(-1);
        expect(nextActive(1, 4, 'a')).toBeUndefined();
        expect(nextActive(1, 4, 'Enter')).toBeUndefined();
    });
});
