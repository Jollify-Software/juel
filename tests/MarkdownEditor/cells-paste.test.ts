import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { markdown } from '@codemirror/lang-markdown';
import { ensureSyntaxTree } from '@codemirror/language';
import { cellsToTable, pasteCells } from '../../src/Editors/MarkdownEditor/CellsPaste';

// COMPETITORS-PLAN OL5, "Table from pasted cells": cells copied from a spreadsheet arrive as tab-separated text.

const CELLS = 'Name\tTickets\r\nAmy\t3\r\nBen | Co\t12\r\n';
const TABLE = '| Name | Tickets |\n| --- | --- |\n| Amy | 3 |\n| Ben \\| Co | 12 |';

function editor(doc: string, at = doc.length) {
    const view = new EditorView({ state: EditorState.create({ doc, selection: { anchor: at }, extensions: [markdown()] }), parent: document.body });
    ensureSyntaxTree(view.state, view.state.doc.length, 5000);
    return view;
}

describe('pasted spreadsheet cells become a table (OL5)', () => {
    test('rows of tab-separated cells, the first the header', () => {
        expect(cellsToTable(CELLS)).toBe(TABLE);
    });

    test('anything else is left as it is', () => {
        expect(cellsToTable('Name\tTickets')).toBeNull();          // one row
        expect(cellsToTable('Amy\nBen\n')).toBeNull();             // one column
        expect(cellsToTable('a\tb\nc\n')).toBeNull();              // rows of different widths
        expect(cellsToTable('Just words.\nMore words.')).toBeNull();
    });

    test('pasted mid-line, the table gets lines of its own', () => {
        const view = editor('Sales: here.', 'Sales: '.length);
        expect(pasteCells(view, CELLS)).toBe(true);
        expect(view.state.doc.toString()).toBe(`Sales: \n\n${TABLE}\n\nhere.`);
        view.destroy();
    });

    test('on an empty line, just the table', () => {
        const view = editor('# Sales\n\n');
        expect(pasteCells(view, CELLS)).toBe(true);
        expect(view.state.doc.toString()).toBe(`# Sales\n\n${TABLE}`);
        view.destroy();
    });

    test('at the end of a line with more after it, a blank line after the table', () => {
        const view = editor('Sales:\nThat was the year.', 'Sales:'.length);
        expect(pasteCells(view, CELLS)).toBe(true);
        expect(view.state.doc.toString()).toBe(`Sales:\n\n${TABLE}\n\nThat was the year.`);
        view.destroy();
    });

    test('on an empty line straight after a line of text, a blank line before the table', () => {
        const view = editor('Sales:\n\nAfter.', 'Sales:\n'.length);
        expect(pasteCells(view, CELLS)).toBe(true);
        expect(view.state.doc.toString()).toBe(`Sales:\n\n${TABLE}\n\nAfter.`);
        view.destroy();
    });

    test('inside a code block, tabs are meant: not a table', () => {
        const doc = '```\n\n```';
        const view = editor(doc, 4);
        expect(pasteCells(view, CELLS)).toBe(false);
        expect(view.state.doc.toString()).toBe(doc);
        view.destroy();
    });
});
