import { blockInsert } from '../../src/Editors/MarkdownEditor/BlockInsert';

const apply = (doc: string, head: number, text: string) => {
    const r = blockInsert(doc, head, text);
    return { doc: doc.slice(0, r.at) + r.insert + doc.slice(r.at), cursor: r.cursor };
};

describe('blockInsert (jollify rounds plan W4.4)', () => {
    const site = '## Welcome\n\nHello.\n\n## Opening hours\n\n| Day | Open |\n|---|---|\n| Sat | 10–4 |\n';
    const section = '## A new section\n\nWhat this section says.';

    test('at the start of a heading, the block goes before it and the section keeps its words (Ade)', () => {
        const head = site.indexOf('## Opening hours');
        const { doc, cursor } = apply(site, head, section);
        expect(doc).toBe('## Welcome\n\nHello.\n\n## A new section\n\nWhat this section says.\n\n## Opening hours\n\n| Day | Open |\n|---|---|\n| Sat | 10–4 |\n');
        expect(doc.slice(0, cursor).endsWith('What this section says.')).toBe(true);
    });

    test('anywhere else on a line, the block goes after that line, as before', () => {
        const head = site.indexOf('Hello.') + 3;
        expect(apply(site, head, section).doc).toBe('## Welcome\n\nHello.\n\n## A new section\n\nWhat this section says.\n\n## Opening hours\n\n| Day | Open |\n|---|---|\n| Sat | 10–4 |\n');
        // At a line's end too.
        expect(apply('One\nTwo', 3, 'X').doc).toBe('One\n\nX\n\nTwo');
    });

    test('on an empty line it goes there, with one blank line each side', () => {
        expect(apply('One\n\n\nTwo', 4, 'X').doc).toBe('One\n\nX\n\nTwo');
        expect(apply('', 0, 'X\n\n').doc).toBe('X\n');
    });

    test('at the very start of the text, before the first line, with no blank line above', () => {
        expect(apply('# Title\n\nWords.', 0, 'X').doc).toBe('X\n\n# Title\n\nWords.');
    });

    test('a line after words with no blank line between gets one', () => {
        expect(apply('Words.\n## Next', 7, 'X').doc).toBe('Words.\n\nX\n\n## Next');
    });
});
