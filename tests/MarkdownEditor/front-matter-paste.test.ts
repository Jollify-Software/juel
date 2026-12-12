import { EditorSelection, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { frontMatterChip, frontMatterMerged, mergedFrontMatter, selectBody } from '../../src/Editors/MarkdownEditor/FrontMatterChip';

// The chip's icons are Parcel data-url imports, which jest can't resolve; the chip's look isn't under test here.
jest.mock('../../src/_Modules/Icons/Lucide', () => ({ lucideIcon: () => '' }));

// DOCUMENT-ROUNDS-FIXES-PLAN W12.6: Ctrl+A + paste of a whole deck in Write kept the folded front matter, and the
// pasted `---` block became slide 1. A paste that starts with its own front matter now brings it in as the settings.

const OLD = '---\ntheme: old\n---\n# Old\n\nOld words';
const NEW = '---\ntitle: New deck\ntheme: new\n---\n# New\n\nNew words';

function editor(doc = OLD) {
    return new EditorView({ state: EditorState.create({ doc, extensions: [frontMatterChip('Deck settings', () => {})] }), parent: document.body });
}

function paste(view: EditorView, text: string) {
    const { from, to } = view.state.selection.main;
    view.dispatch({ changes: { from, to, insert: text }, selection: EditorSelection.cursor(from + text.length), userEvent: 'input.paste' });
}

describe('front-matter chip: pasting front matter (W12.6)', () => {
    test('Ctrl+A (the body, while folded) + paste of a whole deck replaces everything', () => {
        const view = editor();
        expect(selectBody(view)).toBe(true);
        paste(view, NEW);
        expect(view.state.doc.toString()).toBe(NEW);
        view.destroy();
    });

    test('a pasted deck with front matter mid-body replaces the settings; its body goes where it was pasted', () => {
        const view = editor();
        view.dispatch({ selection: { anchor: view.state.doc.length } });
        paste(view, '---\ntheme: new\n---\n# Two');
        expect(view.state.doc.toString()).toBe('---\ntheme: new\n---\n# Old\n\nOld words# Two');
        view.destroy();
    });

    test('a body-only paste over Ctrl+A keeps the settings (as before: W3.4)', () => {
        const view = editor();
        selectBody(view);
        paste(view, '# Just words');
        expect(view.state.doc.toString()).toBe('---\ntheme: old\n---\n# Just words');
        view.destroy();
    });

    test('typing a --- block is not a paste: the folded settings stay', () => {
        const view = editor();
        selectBody(view);
        const { from, to } = view.state.selection.main;
        view.dispatch({ changes: { from, to, insert: '---\nx: 1\n---\n' }, userEvent: 'input.type' });
        expect(view.state.doc.toString()).toBe('---\ntheme: old\n---\n---\nx: 1\n---\n');
        view.destroy();
    });

    // UX-FIXES W2.4 (QUESTIONS §88 Q2): the blocks merge into one, the pasted values winning; one undo step.
    test('a pasted block keeps the old block\'s other settings, the pasted values winning, in one change', () => {
        const view = editor('---\ntheme: old\nfooter: Seawhistle\ntags:\n  - dogs\n---\n# Old');
        selectBody(view);
        let merged = 0;
        const before = view.state;
        const changed = new EditorView({ state: before, parent: document.body, dispatchTransactions: trs => { merged += trs.filter(t => t.annotation(frontMatterMerged)).length; changed.update(trs); } });
        paste(changed, '---\ntitle: New deck\ntheme: new\n---\n# New');
        expect(changed.state.doc.toString()).toBe('---\ntitle: New deck\ntheme: new\nfooter: Seawhistle\ntags:\n  - dogs\n---\n# New');
        expect(merged).toBe(1);
        changed.destroy();
        view.destroy();
    });

    test('mergedFrontMatter: pasted lines first, then the old keys it lacks (with their indented lines)', () => {
        expect(mergedFrontMatter('---\na: 1\nb:\n  - x\nc: 3\n---', '---\nc: 30\nd: 4\n---')).toBe('---\nc: 30\nd: 4\na: 1\nb:\n  - x\n---');
        expect(mergedFrontMatter('---\nTheme: old\n---', '---\ntheme: new\n---')).toBe('---\ntheme: new\n---');
    });
});
