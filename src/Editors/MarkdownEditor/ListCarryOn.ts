import { EditorView } from '@codemirror/view';

/** A carried-on bullet with a typed one after it: `- -`, `* -`, indented or not. */
const Bullets = /^(\s*)([-*+]) [-*+]$/;
/** A carried-on number with a typed one after it: `2. 2.`, `3) 1)`. */
const Numbers = /^(\s*)(\d+[.)]) \d+[.)]$/;

/**
 * Enter in a list point carries the list on (`- ` on the new line). People who type lists the ordinary way then
 * type their own `- `, and got `- - …`, a list inside the list (jollify DOCUMENT-ROUNDS-FIXES-PLAN W1.3a, Bev and
 * Dev). A space typed after a marker that follows the carried-on one, with nothing else on the line before it,
 * keeps one marker: the carried-on one, so a numbered list keeps counting.
 */
export function listCarryOn() {
  return EditorView.inputHandler.of((view, from, to, text) => {
    if (text !== ' ' || from !== to) return false;
    const line = view.state.doc.lineAt(from);
    const before = line.text.slice(0, from - line.from);
    const match = Bullets.exec(before) ?? Numbers.exec(before);
    if (!match) return false;
    const start = line.from + match[1].length;
    view.dispatch({
      changes: { from: start, to: from, insert: match[2] + ' ' },
      selection: { anchor: start + match[2].length + 1 },
      userEvent: 'input.type',
    });
    return true;
  });
}
