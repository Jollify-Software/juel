import { syntaxTree } from '@codemirror/language';
import { EditorView } from '@codemirror/view';

/**
 * Cells copied from a spreadsheet (Excel, Google Sheets, LibreOffice: rows of tab-separated cells) as a Markdown
 * table, the first row its header; null for any other text (one row, one column, or rows of different widths, as a
 * cell holding a line break gives). A `|` in a cell is kept as a character.
 */
export function cellsToTable(text: string): string | null {
    const rows = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
    if (rows.length < 2) return null;
    const cells = rows.map(row => row.split('\t'));
    const width = cells[0].length;
    if (width < 2 || cells.some(row => row.length !== width)) return null;
    const line = (row: string[]) => `| ${row.map(c => c.trim().replace(/\|/g, '\\|')).join(' | ')} |`;
    return [line(cells[0]), `|${' --- |'.repeat(width)}`, ...cells.slice(1).map(line)].join('\n');
}

/**
 * Pastes `text` as a table if it is spreadsheet cells (COMPETITORS-PLAN OL5, "Table from pasted cells"), on lines of
 * its own; not inside a code block, where tabs are meant. True if it did.
 */
export function pasteCells(view: EditorView, text: string): boolean {
    const table = cellsToTable(text);
    if (!table) return false;
    const { from, to } = view.state.selection.main;
    for (let node: { name: string; parent: any } | null = syntaxTree(view.state).resolveInner(from, -1); node; node = node.parent)
        if (/^(FencedCode|CodeBlock|InlineCode)$/.test(node.name)) return false;
    // A blank line on each side, or the text beside it would join the table (a line straight after it is read as one
    // more row).
    const doc = view.state.doc, start = doc.lineAt(from), end = doc.lineAt(to);
    const before = from > start.from ? '\n\n' : start.number > 1 && doc.line(start.number - 1).text.trim() ? '\n' : '';
    const after = to < end.to ? '\n\n' : end.number < doc.lines && doc.line(end.number + 1).text.trim() ? '\n' : '';
    const insert = before + table + after;
    view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + before.length + table.length }, userEvent: 'input.paste', scrollIntoView: true });
    return true;
}

/** The editor's paste handler for spreadsheet cells. */
export function cellsPaste() {
    return EditorView.domEventHandlers({
        paste(event, view) {
            const text = event.clipboardData?.getData('text/plain');
            if (!text || !pasteCells(view, text)) return false;
            event.preventDefault();
            return true;
        },
    });
}
