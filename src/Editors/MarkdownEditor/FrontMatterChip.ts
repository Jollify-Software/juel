// The front-matter chip for juel-markdown-editor (`front-matter-chip="Deck
// settings"`): a leading `---` … `---` block is folded into one chip that
// names it. Clicking the name fires `front-matter-open` (the app opens its own
// settings dialog); the chevron expands it to show the YAML, and collapses it
// again. Putting the cursor inside the block (a search, arrowing in) shows it.
import { Annotation, EditorState, Extension, Facet, Prec, StateEffect, StateField, Text, Transaction } from '@codemirror/state';
import { Decoration, DecorationSet, EditorView, WidgetType, keymap } from '@codemirror/view';
import { lucideIcon } from '../../_Modules/Icons/Lucide';

/** How far down the closing `---` is looked for. */
const MaxLines = 500;

/**
 * The leading front-matter block, from 0 to the end of its closing line, as
 * the writer look's FrontMatter parser reads it. Null when there is none, or
 * while it's unclosed (being typed).
 */
export function frontMatterRange(state: EditorState): { from: number; to: number } | null {
  return frontMatterIn(state.doc);
}

/** `frontMatterRange` for any text: the editor's, or a paste's. */
function frontMatterIn(doc: Text): { from: number; to: number } | null {
  if (doc.lines < 2 || doc.line(1).text.trimEnd() !== '---') return null;
  for (let n = 2; n <= Math.min(doc.lines, MaxLines); n++) {
    const line = doc.line(n);
    const text = line.text.trimEnd();
    if (text === '---' || text === '...') return { from: 0, to: line.to };
  }
  return null;
}

export const toggleFrontMatterEffect = StateEffect.define<boolean>();

class ChipWidget extends WidgetType {
  constructor(readonly label: string, readonly expanded: boolean, readonly onOpen: () => void) { super(); }

  eq(other: ChipWidget) { return other.label === this.label && other.expanded === this.expanded; }

  toDOM(view: EditorView) {
    const chip = document.createElement('div');
    chip.className = 'cm-juel-fm-chip' + (this.expanded ? ' cm-juel-fm-chip-expanded' : '');

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'cm-juel-fm-toggle';
    toggle.title = this.expanded ? 'Hide the YAML' : 'Show the YAML';
    toggle.setAttribute('aria-label', toggle.title);
    toggle.setAttribute('aria-expanded', String(this.expanded));
    const icon = lucideIcon(this.expanded ? 'lucide-chevron-down' : 'lucide-chevron-right');
    if (icon) toggle.style.setProperty('--cm-juel-fm-icon', `url("${icon}")`);
    toggle.addEventListener('mousedown', e => e.preventDefault());
    toggle.addEventListener('click', () => {
      view.dispatch({ effects: toggleFrontMatterEffect.of(!this.expanded) });
    });

    const name = document.createElement('button');
    name.type = 'button';
    name.className = 'cm-juel-fm-name';
    name.textContent = this.label;
    name.addEventListener('mousedown', e => e.preventDefault());
    name.addEventListener('click', () => this.onOpen());

    chip.append(toggle, name);
    return chip;
  }

  ignoreEvent() { return true; }
}

interface ChipState { expanded: boolean; decorations: DecorationSet }

function decorate(state: EditorState, expanded: boolean, label: string, onOpen: () => void): DecorationSet {
  const range = frontMatterRange(state);
  if (!range) return Decoration.none;
  const head = state.selection.main.head;
  const inside = head > range.from && head <= range.to;
  if (expanded || inside) {
    // Shown: the chip sits above the YAML, to collapse it again.
    return Decoration.set(Decoration.widget({ widget: new ChipWidget(label, true, onOpen), block: true, side: -1 }).range(0));
  }
  return Decoration.set(Decoration.replace({ widget: new ChipWidget(label, false, onOpen), block: true }).range(range.from, range.to));
}

const chipTheme = EditorView.baseTheme({
  '.cm-juel-fm-chip': {
    display: 'flex',
    alignItems: 'center',
    gap: '2px',
    width: 'fit-content',
    margin: '2px 0 6px',
    padding: '1px 8px 1px 2px',
    border: '1px solid var(--juel-border, #d0d4da)',
    borderRadius: 'var(--juel-radius-lg, 12px)',
    background: 'var(--juel-raised, #f3f4f6)',
    color: 'var(--juel-text, inherit)',
    fontFamily: 'var(--juel-font, system-ui, sans-serif)',
    fontSize: '0.85em',
  },
  '.cm-juel-fm-chip button': {
    font: 'inherit',
    color: 'inherit',
    background: 'none',
    border: 'none',
    borderRadius: 'var(--juel-radius-sm, 4px)',
    padding: '2px 4px',
    // WCAG 2.5.8: at least 24px each way, so the two buttons are big enough targets side by side.
    minHeight: '24px',
    minWidth: '24px',
    cursor: 'pointer',
  },
  '.cm-juel-fm-chip button:hover': { background: 'var(--juel-selection, rgba(0,0,0,0.08))' },
  '.cm-juel-fm-chip button:focus-visible': { outline: '2px solid var(--juel-accent, #2563eb)', outlineOffset: '1px' },
  '.cm-juel-fm-toggle': { display: 'flex', alignItems: 'center', justifyContent: 'center' },
  '.cm-juel-fm-toggle::before': {
    content: '""',
    width: '14px',
    height: '14px',
    background: 'currentColor',
    mask: 'var(--cm-juel-fm-icon) center / contain no-repeat',
    WebkitMask: 'var(--cm-juel-fm-icon) center / contain no-repeat',
  },
});

/** The chip's state field, for `selectBody`. */
const chipField = Facet.define<StateField<ChipState>, StateField<ChipState> | null>({ combine: values => values[0] ?? null });

/**
 * Select all while the chip is folded: everything after the front matter, so typing over the selection keeps the
 * settings the chip stands for (PERSONA-FIXES W3.4: Select all + typing lost the deck's theme). False, to select the
 * whole text as usual, when there's no chip, the YAML is shown, or the cursor is inside it.
 */
export function selectBody(view: EditorView): boolean {
  const field = view.state.facet(chipField);
  const chip = field ? view.state.field(field, false) : undefined;
  const range = chip && !chip.expanded ? frontMatterRange(view.state) : null;
  if (!range) return false;
  const head = view.state.selection.main.head;
  if (head > range.from && head <= range.to) return false;
  const from = Math.min(range.to + 1, view.state.doc.length);
  view.dispatch({ selection: { anchor: from, head: view.state.doc.length }, userEvent: 'select' });
  return true;
}

/** The writer's own edits at the keyboard or with the mouse; the editor's API (`replaceRange`…) uses plain `input`. */
const WriterEdits = ['input.type', 'input.paste', 'input.drop', 'delete', 'move.drop'];

/** On an edit by the app that joins the last one (`replaceRange` with `joinLast`): typing to the history, but not to the chip's guard. */
export const appEdit = Annotation.define<boolean>();

/** On a paste whose front matter was merged into the old one (UX-FIXES W2.4): the editor fires `front-matter-merged`. */
export const frontMatterMerged = Annotation.define<boolean>();

/** A block's lines between its `---` lines, as entries: a top-level `key:` line with its indented (or `- `) lines after it. */
function frontMatterEntries(block: string): { key: string | null; lines: string[] }[] {
  const inner = block.replace(/\r\n?/g, '\n').split('\n').slice(1, -1);
  const entries: { key: string | null; lines: string[] }[] = [];
  for (const line of inner) {
    const key = /^([^\s#-][^:]*?)\s*:/.exec(line)?.[1] ?? null;
    const last = entries[entries.length - 1];
    if (!key && last?.key && /^(\s+\S|-\s)/.test(line)) last.lines.push(line);
    else entries.push({ key: key?.toLowerCase() ?? null, lines: [line] });
  }
  return entries;
}

/**
 * Two front-matter blocks as one (UX-FIXES W2.4, QUESTIONS §88 Q2): the pasted block's lines as pasted (its values
 * win), then the old block's keys that the pasted one doesn't have. Both with their `---` lines; the pasted closing line.
 */
export function mergedFrontMatter(old: string, pasted: string): string {
  const mine = frontMatterEntries(pasted);
  const keys = new Set(mine.map(e => e.key).filter(Boolean));
  const kept = frontMatterEntries(old).filter(e => e.key && !keys.has(e.key));
  const lines = pasted.replace(/\r\n?/g, '\n').split('\n');
  return [lines[0], ...mine.flatMap(e => e.lines), ...kept.flatMap(e => e.lines), lines[lines.length - 1]].join('\n');
}

/** A paste of one piece of text that starts with its own closed front-matter block, or null. */
function pastedFrontMatter(tr: Transaction): { fromA: number; toA: number; text: Text; block: { from: number; to: number } } | null {
  if (!tr.isUserEvent('input.paste')) return null;
  let found: { fromA: number; toA: number; text: Text } | null = null;
  let count = 0;
  tr.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => { count++; found = { fromA, toA, text: inserted }; });
  if (count !== 1 || !found) return null;
  const piece: { fromA: number; toA: number; text: Text } = found;
  const block = frontMatterIn(piece.text);
  return block ? { ...piece, block } : null;
}

/**
 * While the chip is folded, the writer's own edits can't touch the front matter or the line break after it
 * (PERSONA-FIXES W3.4): typing over a selection that reaches into the chip keeps the chip and replaces only the
 * body's part; Backspace at the body's start does nothing; typing at the very start goes after the chip. The app's
 * own writes (a settings form) still go through, and so does editing the YAML once it's shown.
 */
function guardChip(field: StateField<ChipState>) {
  return EditorState.transactionFilter.of(tr => {
    if (!tr.docChanged || tr.annotation(appEdit) || !WriterEdits.some(e => tr.isUserEvent(e))) return tr;
    const start = tr.startState;
    const chip = start.field(field, false);
    const range = chip && !chip.expanded ? frontMatterRange(start) : null;
    if (!range) return tr;
    const head = start.selection.main.head;
    if (head > range.from && head <= range.to) return tr;
    // The body starts after the closing line's line break; with no body yet, at the end (a line break is added).
    const guard = Math.min(range.to + 1, start.doc.length);
    const gap = guard === range.to ? '\n' : '';
    const pasted = pastedFrontMatter(tr);
    if (pasted) {
      // A paste that brings its own front matter (a whole deck copied from elsewhere, W12.6) brings its settings:
      // over the whole body (Select all while folded) it replaces everything; elsewhere its block replaces the old
      // one and the rest goes where it was pasted.
      // UX-FIXES W2.4 (§88 Q2): the two blocks become one, the pasted values winning and the old block's other
      // settings kept; one change, so Ctrl+Z undoes it, and the editor says so (`front-matter-merged`).
      const { fromA, toA, text, block } = pasted;
      const whole = fromA <= guard && toA === start.doc.length;
      const rest = text.sliceString(Math.min(block.to + 1, text.length));
      const merged = mergedFrontMatter(start.doc.sliceString(0, range.to), text.sliceString(0, block.to));
      const changes = whole
        ? start.changes({ from: 0, to: start.doc.length, insert: merged + text.sliceString(block.to) })
        : start.changes([
          { from: 0, to: range.to, insert: merged },
          { from: Math.max(fromA, guard), to: Math.max(toA, guard), insert: rest ? gap + rest : '' },
        ]);
      const at = whole ? changes.newLength : changes.mapPos(Math.max(toA, guard), 1);
      return { changes, selection: { anchor: at }, scrollIntoView: true, userEvent: tr.annotation(Transaction.userEvent), annotations: frontMatterMerged.of(true) };
    }
    let touched = false;
    const changes: { from: number; to: number; insert: string }[] = [];
    tr.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
      const text = inserted.toString();
      if (fromA >= guard && !(gap && fromA === guard)) { changes.push({ from: fromA, to: toA, insert: text }); return; }
      touched = true;
      const from = Math.max(fromA, guard), to = Math.max(toA, guard);
      if (from < to || text) changes.push({ from, to, insert: text ? gap + text : '' });
    });
    if (!touched) return tr;
    const set = start.changes(changes);
    const at = set.mapPos(Math.max(start.selection.main.to, guard), 1);
    return { changes: set, selection: { anchor: at }, scrollIntoView: true, userEvent: tr.annotation(Transaction.userEvent) };
  });
}

/** Folds the leading front matter into a chip named `label`; `onOpen` runs when the name is clicked. */
export function frontMatterChip(label: string, onOpen: () => void): Extension {
  const field = StateField.define<ChipState>({
    create: state => ({ expanded: false, decorations: decorate(state, false, label, onOpen) }),
    update(value, tr) {
      let expanded = value.expanded;
      for (const effect of tr.effects) if (effect.is(toggleFrontMatterEffect)) expanded = effect.value;
      if (expanded === value.expanded && !tr.docChanged && !tr.selection) return value;
      return { expanded, decorations: decorate(tr.state, expanded, label, onOpen) };
    },
    provide: f => EditorView.decorations.from(f, v => v.decorations),
  });
  return [field, chipField.of(field), guardChip(field), Prec.high(keymap.of([{ key: 'Mod-a', run: selectBody }])), chipTheme];
}
