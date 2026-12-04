/** Where `insertBlock` puts a block, and what it inserts there: `insert` at `at`, then the cursor at `cursor`. */
export interface BlockInsert {
  at: number;
  insert: string;
  cursor: number;
}

/**
 * A block of its own (`text`) for a cursor at `head` in `doc`: after the cursor's line, or **before** it when the
 * cursor is at the start of a line with something on it (jollify DOCUMENT-ROUNDS-FIXES-PLAN W4.4, Ade: a click at the
 * start of `## Opening hours` and Insert › Section put the new section under that heading, which took the hours
 * with it). An empty line takes the block where it is. Exactly one blank line on each side, counting the newlines
 * already there; the cursor goes at the block's end.
 */
export function blockInsert(doc: string, head: number, text: string): BlockInsert {
  const lineStart = doc.lastIndexOf('\n', head - 1) + 1;
  const newline = doc.indexOf('\n', head);
  const lineEnd = newline < 0 ? doc.length : newline;
  const at = lineStart === lineEnd || head === lineStart ? lineStart : lineEnd;
  const behind = doc.slice(Math.max(0, at - 2), at);
  const ahead = doc.slice(at, at + 2);
  const before = at === 0 || behind === '\n\n' ? '' : behind.endsWith('\n') ? '\n' : '\n\n';
  const after = ahead === '' ? '\n' : ahead === '\n\n' ? '' : ahead.startsWith('\n') ? '\n' : '\n\n';
  const body = text.replace(/\n+$/, '');
  return { at, insert: before + body + after, cursor: at + before.length + body.length };
}
