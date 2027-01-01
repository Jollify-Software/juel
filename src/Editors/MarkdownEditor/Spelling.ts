// `<juel-markdown-editor spelling>`: the browser's own spelling, which CodeMirror turns off. What isn't words
// (code, addresses, front matter, `:::` lines, `{…}` settings, `$…$` formulas, `@` names) is left out, so only words
// somebody wrote are underlined. The language is the element's own `lang`, where the browser goes by one.
import { syntaxTree } from '@codemirror/language';
import { EditorState, Extension, Range } from '@codemirror/state';
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate } from '@codemirror/view';

/** The Markdown parser's names for what isn't words. */
const NotWords = new Set(['FrontMatter', 'FencedCode', 'CodeBlock', 'InlineCode', 'URL', 'Autolink', 'LinkLabel', 'HTMLBlock', 'HTMLTag',
  'CommentBlock', 'Comment', 'ProcessingInstruction', 'ProcessingInstructionBlock']);

/** What the parser doesn't know: a `:::` line, a `{…}` with a class, an id or a setting in it, a formula, an `@` name. */
const NotWordsInLine = /^\s*:{3,}.*$|\{[^{}]*[.#=][^{}]*\}|\$[^$\s](?:[^$]*[^$\s])?\$(?!\d)|(?<![\w.])@(?:\[[^\]]*\]|[\w:.-]+)/g;

/** The stretches between `from` and `to` that aren't words: in order, and none overlapping. */
export function notWords(state: EditorState, from = 0, to = state.doc.length): { from: number; to: number }[] {
  const found: { from: number; to: number }[] = [];
  syntaxTree(state).iterate({
    from, to,
    enter: node => {
      if (!NotWords.has(node.name)) return true;
      if (node.to > node.from) found.push({ from: node.from, to: node.to });
      return false;
    },
  });
  for (let at = from; at <= to;) {
    const line = state.doc.lineAt(at);
    for (const match of line.text.matchAll(NotWordsInLine)) found.push({ from: line.from + match.index!, to: line.from + match.index! + match[0].length });
    at = line.to + 1;
  }
  found.sort((a, b) => a.from - b.from || b.to - a.to);
  const joined: { from: number; to: number }[] = [];
  for (const stretch of found) {
    const last = joined[joined.length - 1];
    if (last && stretch.from <= last.to) last.to = Math.max(last.to, stretch.to);
    else if (stretch.to > stretch.from) joined.push({ ...stretch });
  }
  return joined;
}

const unchecked = Decoration.mark({ attributes: { spellcheck: 'false' } });

const leaveOut = ViewPlugin.fromClass(class {
  decorations: DecorationSet;

  constructor(view: EditorView) {
    this.decorations = this.mark(view);
  }

  update(update: ViewUpdate) {
    if (update.docChanged || update.viewportChanged || syntaxTree(update.startState) !== syntaxTree(update.state)) this.decorations = this.mark(update.view);
  }

  private mark(view: EditorView): DecorationSet {
    const ranges: Range<Decoration>[] = [];
    let done = -1;
    for (const { from, to } of view.visibleRanges)
      for (const stretch of notWords(view.state, from, to)) {
        // A stretch longer than what's in view turns up again in the next visible range.
        const start = Math.max(stretch.from, done);
        if (stretch.to > start) ranges.push(unchecked.range(start, done = stretch.to));
      }
    return Decoration.set(ranges);
  }
}, { decorations: plugin => plugin.decorations });

/** The browser's spelling, on in the editor's words. */
export function spelling(): Extension {
  return [EditorView.contentAttributes.of({ spellcheck: 'true' }), leaveOut];
}
