import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { markdown } from '@codemirror/lang-markdown';
import { ensureSyntaxTree } from '@codemirror/language';
import { notWords, spelling } from '../../src/Editors/MarkdownEditor/Spelling';
import { FrontMatter } from '../../src/Editors/MarkdownEditor/WriterLook';

function stateOf(doc: string) {
    const state = EditorState.create({ doc, extensions: [markdown({ extensions: FrontMatter })] });
    ensureSyntaxTree(state, doc.length, 5000);
    return state;
}
const leftOut = (doc: string) => notWords(stateOf(doc)).map(r => doc.slice(r.from, r.to));

describe('spelling checks the words, and nothing else', () => {
    test('words are all checked', () => {
        expect(leftOut('# A heading\n\nSome **strong** words, a [link](\n\n- A point\n\n> A quote. It cost $5 and then $6.')).toEqual([]);
    });

    test('code, addresses, tags and front matter are left out', () => {
        expect(leftOut('---\ntheme: dusk\n---\n\nUse `cnst x` here.')).toEqual(['---\ntheme: dusk\n---', '`cnst x`']);
        expect(leftOut('```js\nlet zz;\n```\n\nWords')).toEqual(['```js\nlet zz;\n```']);
        expect(leftOut('See [the plan](files/plnn.pdf) now')).toEqual(['files/plnn.pdf']);
        expect(leftOut('A <span class="xx">word</span>')).toEqual(['<span class="xx">', '</span>']);
    });

    test('blocks, settings, formulas and names are left out, and the words round them are not', () => {
        expect(leftOut('::: chart bar {legend=none}\nWords\n:::')).toEqual(['::: chart bar {legend=none}', ':::']);
        expect(leftOut('A heading {.cover #tp}')).toEqual(['{.cover #tp}']);
        expect(leftOut('A set {of words} stays')).toEqual([]);
        expect(leftOut('So $x^2 + abc$ is it')).toEqual(['$x^2 + abc$']);
        expect(leftOut('As @smth2020 said, and @[Ann Example] too')).toEqual(['@smth2020', '@[Ann Example]']);
        expect(leftOut('Write to ann@example')).toEqual([]);
    });

    test('stretches inside one another count once', () => {
        const found = notWords(stateOf('```\n::: chart {a=b}\n```\n'));
        expect(found).toHaveLength(1);
    });

    test('in an editor the words have spelling on and the rest off, as it is typed', () => {
        const view = new EditorView({ state: EditorState.create({ doc: 'Words and `cde`.', extensions: [markdown(), spelling()] }), parent: document.body });
        ensureSyntaxTree(view.state, view.state.doc.length, 5000);
        const off = () => [...view.contentDOM.querySelectorAll('[spellcheck="false"]')].map(e => e.textContent);
        expect(view.contentDOM.getAttribute('spellcheck')).toBe('true');
        expect(off().join('')).toBe('`cde`');
        view.dispatch({ changes: { from: 0, insert: 'More `fgh` ' } });
        expect(off().join('')).toBe('`fgh``cde`');
        view.destroy();
    });
});
