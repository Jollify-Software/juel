import { EditorState, Prec, StateField, Transaction } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { syntaxTree } from '@codemirror/language';

/**
 * Typing code in a fenced code block the ordinary way (jollify DOCUMENT-ROUNDS-FIXES-PLAN W1.3a, Dev).
 *
 * People type a code line's own leading spaces, as they see them. Enter already carries the line's indent on, so
 * their spaces were added to it and the code became a staircase (2, 4, 8, 10, 12…); the closing fence, typed after
 * twelve carried spaces, was no longer a fence, so the words after it stayed in the code; and every `{` typed got a
 * `}` added after it, which Enter pushed down to below the code. So, inside a fenced code block:
 *
 * - On a line that holds only the indent Enter carried on, the first space typed replaces that indent: the spaces
 *   the person types are the line's indent, not added to it. If they type none, the carried indent stays.
 * - A closing bracket typed with no spaces of its own on such a line lines up with the line that opened it.
 * - A closing fence typed on such a line (` ``` ` after the carried indent) goes back to the opening fence's indent,
 *   so it closes the block.
 * - Brackets and quotes aren't closed automatically.
 */

/** The indent Enter just carried on: `from`..`to` on its own line, the cursor at `to`. Null once anything else happens. */
const Carried = StateField.define<{ from: number; to: number } | null>({
  create: () => null,
  update(value, tr) {
    if (!tr.docChanged) return tr.selection ? null : value;
    if (!tr.isUserEvent('input')) return null;
    let carried: { from: number; to: number } | null = null;
    tr.changes.iterChanges((_fromA, _toA, fromB, _toB, inserted) => {
      const text = inserted.toString();
      const match = /\n([ \t]+)$/.exec(text);
      if (match && text.trim() === '') {
        const to = fromB + text.length;
        carried = { from: to - match[1].length, to };
      }
    });
    if (!carried) {
      // Backticks typed straight after the carried indent keep it, so a closing fence can still go back.
      if (!value) return null;
      let kept = true;
      tr.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
        const between = tr.startState.sliceDoc(value.to, fromA);
        if (fromA !== toA || inserted.toString() !== '`' || !/^`*$/.test(between)) kept = false;
      });
      return kept ? value : null;
    }
    const { from, to } = carried;
    const line = tr.state.doc.lineAt(to);
    return line.from === from && line.to === to && tr.state.selection.main.head === to ? carried : null;
  },
});

/** The fenced code block holding `pos` (not on its opening fence's line), or null. */
function fenceAt(state: EditorState, pos: number) {
  for (let node: ReturnType<ReturnType<typeof syntaxTree>['resolveInner']> | null = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
    if (node.name === 'FencedCode') {
      const open = state.doc.lineAt(node.from);
      return pos > open.to ? { indent: /^[ \t]*/.exec(open.text)![0], start: open.to + 1 } : null;
    }
  }
  return null;
}

const Brackets = '([{\'"`';
const Closers: Record<string, string> = { ')': '(', ']': '[', '}': '{' };

/** The indent of the line holding the bracket that `closer`, typed at `pos`, closes (from `start`), or null. */
function openerIndent(state: EditorState, start: number, pos: number, closer: string): string | null {
  const text = state.sliceDoc(start, pos);
  let depth = 0;
  for (let i = text.length - 1; i >= 0; i--) {
    if (text[i] === closer) depth++;
    else if (text[i] === Closers[closer] && depth-- === 0) return /^[ \t]*/.exec(state.doc.lineAt(start + i).text)![0];
  }
  return null;
}

export function codeCarryOn() {
  return [
    Carried,
    // Before basicSetup's closeBrackets, which would otherwise take the bracket first.
    Prec.high(EditorView.inputHandler.of((view, from, to, text) => {
      if (from !== to || text.length !== 1) return false;
      const { state } = view;
      const fence = fenceAt(state, from);
      if (!fence) return false;
      const carried = state.field(Carried);
      const line = state.doc.lineAt(from);
      if (text === ' ' && carried && carried.to === from) {
        view.dispatch({
          changes: { from: carried.from, to: carried.to, insert: ' ' },
          selection: { anchor: carried.from + 1 },
          userEvent: 'input.type',
          annotations: Transaction.addToHistory.of(true),
        });
        return true;
      }
      const before = line.text.slice(0, from - line.from);
      if (text in Closers && carried && carried.to === from) {
        // A closing bracket typed with no spaces of its own lines up with the line that opened it, as code editors do.
        const indent = openerIndent(state, fence.start, carried.from, text);
        if (indent !== null) {
          view.dispatch({
            changes: { from: carried.from, to: carried.to, insert: indent + text },
            selection: { anchor: carried.from + indent.length + 1 },
            userEvent: 'input.type',
          });
          return true;
        }
      }
      if (text === '`' && carried && /^[ \t]+``$/.test(before) && carried.to - line.from === before.length - 2) {
        view.dispatch({
          changes: { from: line.from, to: from, insert: fence.indent + '```' },
          selection: { anchor: line.from + fence.indent.length + 3 },
          userEvent: 'input.type',
        });
        return true;
      }
      if (Brackets.includes(text)) {
        // Typed as is: inserted here, so closeBrackets (basicSetup) never sees it.
        view.dispatch({ changes: { from, insert: text }, selection: { anchor: from + 1 }, userEvent: 'input.type' });
        return true;
      }
      return false;
    })),
  ];
}
