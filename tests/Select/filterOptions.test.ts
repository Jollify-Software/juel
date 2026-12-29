import { chosenBySearch, filterOptions } from '../../src/Editors/Select/filterOptions';

// A font list as a juel-select gets it: groups, each option drawn in itself through a style field.
const fonts = [
    { text: 'Used lately', children: [{ text: 'Roboto', value: 'Roboto, sans-serif', style: 'font-family: Roboto, sans-serif' }] },
    { text: 'Plain', children: [
        { text: 'Inter', value: 'Inter, sans-serif', style: 'font-family: Inter, sans-serif' },
        { text: 'Roboto', value: 'Roboto, sans-serif', style: 'font-family: Roboto, sans-serif' },
    ] },
    { text: 'With serifs', children: [{ text: 'Merriweather', value: 'Merriweather, serif', style: 'font-family: Merriweather, serif' }] },
    { text: 'Georgia', value: 'Georgia, serif', style: 'font-family: Georgia, serif' },
];
const texts = (data: any[]): string[] => data.flatMap(d => d.children ? [`${d.text}:`, ...texts(d.children)] : [d.text]);

describe('juel-select search (filterOptions)', () => {
    test('searches only the words shown, ignoring case: a letter of the style or value matches nothing', () => {
        expect(texts(filterOptions(fonts, 'MERRI'))).toEqual(['With serifs:', 'Merriweather']);
        // "family" and "sans-serif" are in every style and value, in no name.
        expect(filterOptions(fonts, 'family')).toEqual([]);
        expect(filterOptions(fonts, 'sans-serif')).toEqual([]);
    });

    test('a group keeps only its options that match, and goes when none do; a group whose name matches stays whole', () => {
        expect(texts(filterOptions(fonts, 'robo'))).toEqual(['Used lately:', 'Roboto', 'Plain:', 'Roboto']);
        expect(texts(filterOptions(fonts, 'plain'))).toEqual(['Plain:', 'Inter', 'Roboto']);
    });

    test('nothing matching gives nothing (the list then says so), an empty search everything, and the data is unchanged', () => {
        const before = JSON.stringify(fonts);
        expect(filterOptions(fonts, 'zzz')).toEqual([]);
        expect(filterOptions(fonts, '  ')).toEqual(fonts);
        filterOptions(fonts, 'robo');
        expect(JSON.stringify(fonts)).toBe(before);
    });

    test('other field names', () => {
        expect(filterOptions([{ name: 'Apple', kids: [{ name: 'Pear' }] }], 'pea', 'name', 'kids')).toEqual([{ name: 'Apple', kids: [{ name: 'Pear' }] }]);
    });
});

describe('chosenBySearch (Enter in the search box)', () => {
    const fonts: Record<string, any>[] = [
        { text: 'Recent', children: [{ text: 'Nunito', value: 'Nunito' }] },
        { text: 'Serif', children: [{ text: 'Merriweather', value: 'Merriweather' }, { text: 'Gelasio', value: 'Gelasio' }] },
        { text: 'Sans', children: [{ text: 'Nunito Sans', value: 'Nunito Sans' }, { text: 'Source Sans 3', value: 'Source Sans 3' }] },
    ];

    it('chooses the option named exactly as typed, whatever its case', () => {
        expect(chosenBySearch(fonts, 'nunito sans')?.value).toBe('Nunito Sans');
        expect(chosenBySearch(fonts, ' GELASIO ')?.value).toBe('Gelasio');
    });

    it('else the first that matches, in the order shown', () => {
        expect(chosenBySearch(fonts, 'source')?.value).toBe('Source Sans 3');
        expect(chosenBySearch(fonts, 'nun')?.value).toBe('Nunito');
    });

    it('nothing when nothing matches or nothing is typed', () => {
        expect(chosenBySearch(fonts, 'Comic')).toBeUndefined();
        expect(chosenBySearch(fonts, '  ')).toBeUndefined();
    });
});

describe('chosenBySearch, with a longer name that holds the search first', () => {
    const fonts = [{ text: 'Cormorant Garamond' }, { text: 'EB Garamond' }, { text: 'On this computer', children: [{ text: 'Garamonde' }, { text: 'Garamond (this computer only)' }] }];
    test('the one that starts with it as a whole word', () => expect(chosenBySearch(fonts, 'garamond')?.text).toBe('Garamond (this computer only)'));
    test('its exact name before that', () => expect(chosenBySearch([...fonts, { text: 'Garamond' }], 'Garamond')?.text).toBe('Garamond'));
    test('else the first that holds it', () => expect(chosenBySearch(fonts, 'gara')?.text).toBe('Cormorant Garamond'));
});
