import { LitElement, html, css } from 'lit';
import { customElement, property, queryAssignedElements, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { lucideIcon } from '../../_Modules/Icons/Lucide';
import { TableEvents } from './TableEvents';
import { CellCompare, SortDirection, sortRows } from './sortRows';
import { TableGrid, addColumn, addRow, isCellBlock, moveRow, normaliseGrid, pasteCells, readTsv, removeColumn, removeRow, setCell } from './editTable';

export enum SelectionMode {
  None = 'none',
  Single = 'single',
  Multiple = 'multiple',
  Check = 'check'
}

/**
 * Sorting: `sortable` on the table makes every bound column sortable, or set
 * it per `<juel-column sortable>`. A sortable header is a button that cycles
 * ascending -> descending -> unsorted, and its `<th>` carries `aria-sort`.
 * `sort-field` / `sort-direction` hold the current sort (settable), each
 * change fires `sort-changed` `{ field, direction }`, and with
 * `external-sort` the table only shows the indicators and leaves ordering
 * `data` to the page (a server-side sort). Selection and every event's
 * `index` refer to the row's position in `data`, not on screen.
 *
 * Empty: with no rows, one full-width row shows the `empty` slot, or
 * `empty-text` (default "No rows").
 *
 * Editable (`<juel-table editable>`): a grid of text the user types into, for data such as a chart's.
 * The grid is `value` (`string[][]`, the first row being the column headings), not `data` or
 * `<juel-column>`s, and every edit fires `value-changed` `{ value }` with a new grid. Tab / Shift+Tab,
 * Enter and the arrow keys move between cells (left and right only at the start or end of the text);
 * Tab on the last cell, or Enter on the last row, adds a row. **+** adds a column (after the last) or
 * a row (under the last); **-** on a heading or a row, shown on hover or focus, removes it, never the
 * last column or body row. Pasting a block of cells (tab-separated lines, as a spreadsheet copies)
 * into a cell spreads it right and down, growing the grid. Each heading has a slot `column-<i>` and
 * each body row's first cell a slot `row-<i>` (both from 0) for the page's own controls, such as a
 * colour per series. Sorting and selection are off while editable.
 *
 * `wrap` (with `editable`): each cell wraps its text and grows to fit it, for longer words such as a
 * sentence about someone in a list. Enter still moves (or adds a row) and Shift+Enter starts a new line in
 * the cell; up and down leave the cell only from the start or end of its text.
 *
 * Picture cells (with `editable`): `cellKind(column, heading)` returning `'picture'` makes that column's body
 * cells a button (the picture, through `pictureSrc(value)`, and "Choose a picture" / "Change the picture")
 * instead of a text box, so a person never types a file's name. A click, Enter or Space fires
 * `picture-requested` `{ row, column, value }`; the page opens its own picker and answers with
 * `setCellValue(row, column, path)`. Headings stay text; Tab and the arrow keys move through a picture cell
 * as through an empty one.
 *
 * Reorder (with `editable`): each body row has a grip to drag it to another place (a mouse, pen or finger), and
 * Alt+Up / Alt+Down in one of its cells move it one place, the cursor going with it. The headings never move.
 */
/** A Lucide glyph on one of the editable table's add and remove buttons. */
const toolIcon = (glyph: string) => html`<span class="tool-icon" aria-hidden="true" style=${`--icon: url("${lucideIcon(glyph)}")`}></span>`;

@customElement('juel-table')
export class JuelTable extends LitElement {
  @property({ type: Array }) data: Record<string, any>[] = [];
  @property({ type: String }) selection: SelectionMode = SelectionMode.None;
  @property({ type: Boolean }) sortable = false;
  @property({ type: String, attribute: 'sort-field', reflect: true }) sortField: string | null = null;
  @property({ type: String, attribute: 'sort-direction', reflect: true }) sortDirection: SortDirection | null = null;
  @property({ type: Boolean, attribute: 'external-sort' }) externalSort = false;
  @property({ type: String, attribute: 'empty-text' }) emptyText = 'No rows';
  /** Make the table a grid of text to type into (see the class notes); its content is then `value`. */
  @property({ type: Boolean, reflect: true }) editable = false;
  /** Editable cells that wrap their text and grow to fit it (see the class notes). */
  @property({ type: Boolean, reflect: true }) wrap = false;
  /** The editable grid: rows of cells, the first row the column headings. Normalised on each edit (rectangular, at least one column and one body row). */
  @property({ attribute: false }) value: string[][] = [];
  /** The editable table's own words, for another language: the add and remove buttons and the cells' accessible names. */
  @property({ attribute: false }) labels = {
    addRow: 'Add a row', addColumn: 'Add a column', removeRow: 'Remove this row', removeColumn: 'Remove this column',
    heading: (column: number) => `Column ${column + 1} heading`, cell: (row: number, column: number) => `Row ${row}, column ${column + 1}`,
    choosePicture: 'Choose a picture', changePicture: 'Change the picture',
    moveRow: 'Drag to move this row (or Alt+Up and Alt+Down in one of its cells)',
  };

  /** A row being dragged by its handle: the grid row it came from and the one it would land on. */
  @state() private dragging: { from: number; over: number } | null = null;

  /** The body row (a grid row, ≥ 1) under `y` on screen, by the rows' boxes; above them all is row 1, below them the last. */
  private rowAt(y: number): number {
    const rows = Array.from(this.renderRoot.querySelectorAll<HTMLTableRowElement>('table.editable tbody tr'));
    const index = rows.findIndex(r => y < r.getBoundingClientRect().bottom);
    return (index < 0 ? rows.length - 1 : index) + 1;
  }

  private onHandleDown(row: number, event: PointerEvent) {
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    this.dragging = { from: row, over: row };
  }

  private onHandleMove(event: PointerEvent) {
    if (!this.dragging) return;
    const over = this.rowAt(event.clientY);
    if (over !== this.dragging.over) this.dragging = { ...this.dragging, over };
  }

  private onHandleUp(event: PointerEvent) {
    const drag = this.dragging;
    if (!drag) return;
    this.dragging = null;
    if (event.type === 'pointerup' && drag.over !== drag.from) this.commitGrid(moveRow(this.grid, drag.from, drag.over));
  }
  /** Which editable columns hold a picture rather than text (see the class notes); null: every column is text. */
  @property({ attribute: false }) cellKind: ((column: number, heading: string) => 'text' | 'picture') | null = null;
  /** A picture cell's value as an image address for its thumbnail; null (or no function): no thumbnail. */
  @property({ attribute: false }) pictureSrc: ((value: string) => string | null) | null = null;

  /** Sets cell (`row`, `column`) of the editable grid (row 0 is the headings) and fires `value-changed`, as typing does: the answer to `picture-requested`. */
  setCellValue(row: number, column: number, text: string) {
    this.commitGrid(setCell(this.grid, row, column, text));
  }

  private isPictureColumn(grid: TableGrid, column: number): boolean {
    return this.cellKind?.(column, grid[0][column]) === 'picture';
  }

  private requestPicture(row: number, column: number) {
    this.dispatchEvent(new CustomEvent(TableEvents.PictureRequested, {
      detail: { row, column, value: this.grid[row]?.[column] ?? '' },
      bubbles: true,
      composed: true
    }));
  }

  /** The editable cell to focus after the next render (grid row, column), with the caret at its end. */
  private pendingFocus: { row: number; column: number } | null = null;

  @queryAssignedElements({ slot: 'columns' }) columns?: JuelColumn[];

  private selectedRows: Set<number> = new Set();

  // Roving tabindex: one row is in the tab order and the arrow keys move
  // between them, rather than every row being its own tab stop (40 rows would
  // otherwise mean 40 presses to get past the table).
  @state() private focusedRow = 0;

  // Rows are operable when the table has a selection mode. A selection="none"
  // table is display-only as far as the keyboard is concerned — it still
  // fires cell-clicked on a click, but nothing about it says "these rows do
  // something", so it gets no focus ring, no pointer cursor and no tab stop.
  private get interactive(): boolean {
    return this.selection !== SelectionMode.None;
  }

  private handleCellClick(row: Record<string, any>, column: string, event: Event) {
    //event.stopPropagation(); // Prevent event bubbling
    this.dispatchEvent(new CustomEvent(TableEvents.CellClicked, {
      detail: { row, column, value: row[column] },
      bubbles: true,
      composed: true
    }));
  }

  private handleRowClick(row: Record<string, any>, index: number, event: Event) {
    if (this.selection === SelectionMode.Single) {
      this.selectedRows.clear();
      this.selectedRows.add(index);
    } else if (this.selection === SelectionMode.Multiple) {
      if (this.selectedRows.has(index)) {
        this.selectedRows.delete(index);
      } else {
        this.selectedRows.add(index);
      }
    }
    this.dispatchEvent(new CustomEvent(TableEvents.RowSelected, {
      detail: { selectedRows: Array.from(this.selectedRows) },
      bubbles: true,
      composed: true
    }));
    this.requestUpdate();
  }

  // Both a click and Enter/Space land here, so a consumer that navigates on a
  // row reaches keyboard users as well as mouse users.
  private activateRow(row: Record<string, any>, index: number) {
    this.dispatchEvent(new CustomEvent(TableEvents.RowActivated, {
      detail: { row, index },
      bubbles: true,
      composed: true
    }));
  }

  private focusRow(index: number) {
    const rows = this.renderRoot.querySelectorAll<HTMLTableRowElement>('tbody tr');
    if (!rows.length) return;
    const clamped = Math.max(0, Math.min(index, rows.length - 1));
    this.focusedRow = clamped;
    // The tabindex swap is a render away, so focus after it lands.
    this.updateComplete.then(() => {
      this.renderRoot.querySelectorAll<HTMLTableRowElement>('tbody tr')[clamped]?.focus();
    });
  }

  // `index` is the row's place in `data`; `position` is where it is on screen.
  private handleRowKeydown(row: Record<string, any>, index: number, position: number, event: KeyboardEvent) {
    switch (event.key) {
      case 'ArrowDown': event.preventDefault(); this.focusRow(position + 1); break;
      case 'ArrowUp': event.preventDefault(); this.focusRow(position - 1); break;
      case 'Home': event.preventDefault(); this.focusRow(0); break;
      case 'End': event.preventDefault(); this.focusRow(this.data.length - 1); break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (this.selection === SelectionMode.Check) {
          if (this.selectedRows.has(index)) this.selectedRows.delete(index); else this.selectedRows.add(index);
          this.dispatchEvent(new CustomEvent(TableEvents.RowSelected, {
            detail: { selectedRows: Array.from(this.selectedRows) },
            bubbles: true,
            composed: true
          }));
          this.requestUpdate();
        } else {
          this.handleRowClick(row, index, event);
        }
        this.activateRow(row, index);
        break;
    }
  }

  private handleCheckboxChange(index: number, event: Event) {
    const checkbox = event.target as HTMLInputElement;
    if (checkbox.checked) {
      this.selectedRows.add(index);
    } else {
      this.selectedRows.delete(index);
    }
    this.dispatchEvent(new CustomEvent(TableEvents.RowSelected, {
      detail: { selectedRows: Array.from(this.selectedRows) },
      bubbles: true,
      composed: true
    }));
    this.requestUpdate();
  }

  private isSortable(field: string, column?: JuelColumn): boolean {
    if (!field) return false; // an unbound column has nothing to sort by
    return column ? column.sortable || this.sortable : this.sortable;
  }

  // Click on a sortable header: ascending -> descending -> unsorted.
  private toggleSort(field: string) {
    let direction: SortDirection | null = 'asc';
    if (this.sortField === field) {
      direction = this.sortDirection === 'asc' ? 'desc' : this.sortDirection === 'desc' ? null : 'asc';
    }
    this.sortField = direction ? field : null;
    this.sortDirection = direction;
    this.dispatchEvent(new CustomEvent(TableEvents.SortChanged, {
      detail: { field: this.sortField, direction: this.sortDirection },
      bubbles: true,
      composed: true
    }));
  }

  // Indices into `data`, in display order.
  private displayOrder(): number[] {
    if (this.externalSort) return this.data.map((_, i) => i);
    const column = this.columns?.find(c => c.field === this.sortField);
    return sortRows(this.data, this.sortField, this.sortDirection, column?.compare ?? undefined);
  }

  private renderHeader(field: string, label: string, column?: JuelColumn) {
    if (!this.isSortable(field, column)) return html`<th>${label}</th>`;
    const direction = this.sortField === field ? this.sortDirection : null;
    const ariaSort = direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : 'none';
    const indicator = direction === 'asc' ? '\u25B2' : direction === 'desc' ? '\u25BC' : '\u21C5';
    return html`
      <th aria-sort=${ariaSort} class="sortable">
        <button type="button" class="sort" @click=${() => this.toggleSort(field)}>
          <span>${label}</span><span class="sort-indicator" aria-hidden="true">${indicator}</span>
        </button>
      </th>`;
  }

  /** The editable grid as shown: `value`, normalised. */
  private get grid(): TableGrid {
    return normaliseGrid(this.value);
  }

  /** Sets the grid and says so (`value-changed`); `focus` names the cell to move to after the render. */
  private commitGrid(grid: TableGrid, focus?: { row: number; column: number }) {
    this.value = grid;
    if (focus) this.pendingFocus = focus;
    this.dispatchEvent(new CustomEvent(TableEvents.ValueChanged, {
      detail: { value: grid.map(r => [...r]) },
      bubbles: true,
      composed: true
    }));
  }

  /** Puts the cursor in cell (`row`, `column`) of the editable grid (row 0 is the headings), at the end of its text. */
  focusCell(row: number, column: number) {
    this.pendingFocus = { row, column };
    this.requestUpdate();
  }

  protected updated(changed: Map<PropertyKey, unknown>) {
    super.updated?.(changed);
    const target = this.pendingFocus;
    if (!target || !this.editable) return;
    this.pendingFocus = null;
    const input = this.renderRoot.querySelector<HTMLElement>(`.cell-input[data-row="${target.row}"][data-column="${target.column}"]`);
    if (!input) return;
    input.focus();
    if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)) return; // a picture cell's button
    const end = input.value.length;
    input.setSelectionRange(end, end);
  }

  private onCellInput(row: number, column: number, event: Event) {
    this.commitGrid(setCell(this.grid, row, column, (event.target as HTMLInputElement).value));
  }

  private onCellPaste(row: number, column: number, event: ClipboardEvent) {
    const text = event.clipboardData?.getData('text/plain') ?? '';
    if (!isCellBlock(text)) return; // one cell's text: the input pastes it itself
    event.preventDefault();
    const { grid, end } = pasteCells(this.grid, row, column, readTsv(text));
    this.commitGrid(grid, end);
  }

  private onCellKeydown(row: number, column: number, event: KeyboardEvent) {
    const grid = this.grid;
    const last = { row: grid.length - 1, column: grid[0].length - 1 };
    const target = event.target as HTMLElement;
    // A picture cell (a button) has no text: the arrows leave it at once, and Enter / Space choose a picture.
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); this.requestPicture(row, column); return; }
    }
    const input = target as HTMLInputElement | HTMLTextAreaElement;
    const text = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
    const atStart = !text || (input.selectionStart === 0 && input.selectionEnd === 0);
    const atEnd = !text || (input.selectionStart === input.value.length && input.selectionEnd === input.value.length);
    const move = (r: number, c: number) => { event.preventDefault(); this.focusCell(r, c); };
    // Alt+Up / Alt+Down move the whole body row (the keyboard's way to drag its handle); the cursor goes with it.
    if (event.altKey && row > 0 && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      const to = row + (event.key === 'ArrowUp' ? -1 : 1);
      if (to >= 1 && to <= last.row) this.commitGrid(moveRow(grid, row, to), { row: to, column });
      return;
    }
    // Alt+Delete takes the row away, or on a heading its column: the keyboard's way to the − buttons.
    if (event.altKey && event.key === 'Delete') {
      event.preventDefault();
      if (row > 0 && last.row > 1) this.commitGrid(removeRow(grid, row), { row: Math.min(row, last.row - 1), column });
      else if (row === 0 && last.column > 0) this.commitGrid(removeColumn(grid, column), { row: 0, column: Math.min(column, last.column - 1) });
      return;
    }
    switch (event.key) {
      case 'Tab':
        // The headings: the browser's own order, so what's beside them (a column's colour, +) is on the way.
        if (row === 0) return;
        if (event.shiftKey) {
          if (column > 0) move(row, column - 1);
          else if (row > 0) move(row - 1, last.column);
          return; // Shift+Tab on the first heading leaves the table
        }
        if (column < last.column) move(row, column + 1);
        else if (row < last.row) move(row + 1, 0);
        // From a last row with nothing in it, Tab leaves the table and takes the row away: it only ever made more.
        else if (row > 1 && grid[row].every(cell => !cell.trim())) this.dropEmptyLastRow();
        else { event.preventDefault(); this.commitGrid(addRow(grid), { row: row + 1, column: 0 }); }
        return;
      case 'Enter':
        if (this.wrap && event.shiftKey) return; // a new line in the cell
        if (row < last.row) move(row + 1, column);
        else if (row > 1 && grid[row].every(cell => !cell.trim())) event.preventDefault();
        else { event.preventDefault(); this.commitGrid(addRow(grid), { row: row + 1, column }); }
        return;
      case 'ArrowDown': if (row < last.row && (!this.wrap || atEnd)) move(row + 1, column); return;
      case 'ArrowUp': if (row > 0 && (!this.wrap || atStart)) move(row - 1, column); return;
      case 'ArrowLeft':
        if (column > 0 && atStart) move(row, column - 1);
        return;
      case 'ArrowRight':
        if (column < last.column && atEnd) move(row, column + 1);
        return;
    }
  }

  /** Once the focus has gone on from it: taking it away first would lose the place Tab goes on from. */
  private dropEmptyLastRow() {
    setTimeout(() => {
      const grid = this.grid, row = grid.length - 1;
      if (row > 1 && grid[row].every(cell => !cell.trim()) && !this.shadowRoot?.activeElement?.closest('tbody')) this.commitGrid(removeRow(grid, row));
    });
  }

  private renderEditable() {
    const grid = this.grid;
    const width = grid[0].length;
    const l = this.labels;
    const input = (row: number, column: number, label: string) => this.wrap
      ? html`<textarea rows="1" class="cell-input" data-row=${row} data-column=${column}
          aria-label=${label} .value=${live(grid[row][column])}
          @input=${(e: Event) => this.onCellInput(row, column, e)}
          @keydown=${(e: KeyboardEvent) => this.onCellKeydown(row, column, e)}
          @paste=${(e: ClipboardEvent) => this.onCellPaste(row, column, e)}></textarea>`
      : html`<input type="text" class="cell-input" data-row=${row} data-column=${column}
          aria-label=${label} .value=${live(grid[row][column])}
          @input=${(e: Event) => this.onCellInput(row, column, e)}
          @keydown=${(e: KeyboardEvent) => this.onCellKeydown(row, column, e)}
          @paste=${(e: ClipboardEvent) => this.onCellPaste(row, column, e)}>`;
    const picture = (row: number, column: number, label: string) => {
      const value = grid[row][column];
      const src = value ? this.pictureSrc?.(value) ?? null : null;
      const words = value ? l.changePicture : l.choosePicture;
      return html`<button type="button" class="cell-input cell-picture" data-row=${row} data-column=${column}
          aria-label="${label}: ${words}" @click=${() => this.requestPicture(row, column)}
          @keydown=${(e: KeyboardEvent) => this.onCellKeydown(row, column, e)}>${src
            ? html`<img class="picture-thumb" src=${src} alt="">`
            : html`<span class="picture-thumb picture-none">${toolIcon('lucide-image')}</span>`}<span class="picture-words">${words}</span></button>`;
    };
    const body = (row: number, column: number, label: string) =>
      this.isPictureColumn(grid, column) ? picture(row, column, label) : input(row, column, label);
    return html`
      <table class="editable">
        <thead>
          <tr>
            ${grid[0].map((_, column) => html`<th class="edit-heading">
              <div class="cell-box"><slot name="column-${column}"></slot>${input(0, column, l.heading(column))}
                <button type="button" class="remove remove-column" tabindex="-1" title="${l.removeColumn} (Alt+Delete)" aria-keyshortcuts="Alt+Delete" aria-label="${l.removeColumn} (${column + 1})"
                  ?disabled=${width <= 1} @click=${() => this.commitGrid(removeColumn(grid, column))}>${toolIcon('lucide-trash-2')}</button></div>
            </th>`)}
            <th class="tools"><button type="button" class="add add-column" title=${l.addColumn} aria-label=${l.addColumn}
              @click=${() => this.commitGrid(addColumn(grid), { row: 0, column: width })}>${toolIcon('lucide-plus')}</button></th>
          </tr>
        </thead>
        <tbody>
          ${grid.slice(1).map((cells, i) => html`<tr class=${this.dragging?.from === i + 1 ? 'dragged' : this.dragging?.over === i + 1 ? (this.dragging.over < this.dragging.from ? 'drop-above' : 'drop-below') : ''}>
            ${cells.map((_, column) => html`<td>
              <div class="cell-box">${column === 0 ? html`<slot name="row-${i}"></slot>` : ''}${body(i + 1, column, l.cell(i + 1, column))}</div>
            </td>`)}
            <td class="tools"><button type="button" class="move-row" tabindex="-1" title=${l.moveRow} aria-label="${l.moveRow} (${i + 1})"
              ?disabled=${grid.length <= 2}
              @pointerdown=${(e: PointerEvent) => this.onHandleDown(i + 1, e)} @pointermove=${(e: PointerEvent) => this.onHandleMove(e)}
              @pointerup=${(e: PointerEvent) => this.onHandleUp(e)} @pointercancel=${(e: PointerEvent) => this.onHandleUp(e)}>${toolIcon('lucide-grip-vertical')}</button><button type="button" class="remove remove-row" tabindex="-1" title="${l.removeRow} (Alt+Delete)" aria-keyshortcuts="Alt+Delete" aria-label="${l.removeRow} (${i + 1})"
              ?disabled=${grid.length <= 2} @click=${() => this.commitGrid(removeRow(grid, i + 1))}>${toolIcon('lucide-trash-2')}</button></td>
          </tr>`)}
        </tbody>
        <tfoot>
          <tr><td class="tools" colspan=${width + 1}><button type="button" class="add add-row" title=${l.addRow} aria-label=${l.addRow}
            @click=${() => this.commitGrid(addRow(grid), { row: grid.length, column: 0 })}>${toolIcon('lucide-plus')}</button></td></tr>
        </tfoot>
      </table>
      <slot name="columns" hidden></slot>`;
  }

  private renderCellTemplate(template: HTMLTemplateElement, context: any) {
    const fragment = template.content.cloneNode(true) as DocumentFragment;

    // Helper to replace {{field}} in a string
    const replaceVars = (text: string) =>
      text.replace(/\{\{(.*?)\}\}/g, (_, key) => context[key.trim()] ?? '');

    // Replace in direct text nodes of the fragment
    fragment.childNodes.forEach(node => {
      if (node.nodeType === Node.TEXT_NODE) {
        node.textContent = replaceVars(node.textContent ?? '');
      }
    });

    // Replace in text nodes and attributes inside elements
    fragment.querySelectorAll('*').forEach(node => {
      // Replace in text nodes
      node.childNodes.forEach(child => {
        if (child.nodeType === Node.TEXT_NODE) {
          child.textContent = replaceVars(child.textContent ?? '');
        }
      });
      // Replace in attributes
      Array.from(node.attributes ?? []).forEach(attr => {
        attr.value = replaceVars(attr.value);
      });
    });

    return html`${fragment}`;
  }

  static styles = css`
    /* The host defaulted to display:inline, so the block <table> inside it
       overflowed rather than being laid out by it — a table can't be sized,
       scrolled or margined predictably from a page that way. */
    :host {
      display: block;
      overflow-x: auto;
    }
    /* An editable table doesn't scroll itself: its cells' slotted controls (a colour picker) open
       popups that a scroller would clip. The page scrolls around it instead. */
    :host([editable]) {
      overflow: visible;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th, td {
      border: 1px solid #ddd;
      padding: 8px;
    }
    th {
      background-color: #f4f4f4;
      text-align: left;
    }
    /* Only rows that actually do something get the affordance — a
       display-only table used to show a pointer cursor and a hover highlight
       that promised an interaction it didn't have. */
    tr.interactive:hover {
      background-color: var(--hover-color, #f9f9f9);
      cursor: pointer;
    }
    tr.interactive:focus-visible {
      outline: 2px solid var(--primary, #007bff);
      outline-offset: -2px;
    }
    tr.selected {
      background-color: var(--selected-color, #d3e4ff);
    }
    th.sortable { padding: 0; }
    button.sort {
      all: unset;
      box-sizing: border-box;
      display: flex;
      width: 100%;
      gap: 0.5em;
      justify-content: space-between;
      align-items: center;
      padding: 8px;
      cursor: pointer;
      font-weight: inherit;
    }
    button.sort:focus-visible {
      outline: 2px solid var(--primary, #007bff);
      outline-offset: -2px;
    }
    .sort-indicator { opacity: 0.4; font-size: 0.8em; }
    th[aria-sort="ascending"] .sort-indicator,
    th[aria-sort="descending"] .sort-indicator { opacity: 1; }
    /* Editable: cells are text boxes; minus shows on the heading's or row's hover/focus, + after the
       last column and under the last row. */
    table.editable th, table.editable td { padding: 0; }
    table.editable th { background-color: var(--juel-raised, #f4f4f4); }
    table.editable th, table.editable td:not(.tools) { border-color: var(--juel-border, #ddd); }
    .cell-box { display: flex; align-items: center; gap: 2px; position: relative; }
    .cell-box ::slotted(*) { flex: none; margin-left: 4px; }
    input.cell-input {
      flex: 1; min-width: 4em; box-sizing: border-box; width: 100%;
      border: 0; margin: 0; padding: 6px 8px; font: inherit; color: inherit; background: transparent;
    }
    th input.cell-input, th textarea.cell-input { font-weight: 600; }
    /* wrap: a cell grows to its text (field-sizing), never a scroll bar or a drag handle. */
    textarea.cell-input {
      flex: 1; min-width: 6em; box-sizing: border-box; width: 100%; display: block; resize: none; overflow: hidden;
      field-sizing: content; min-height: 2.2em; border: 0; margin: 0; padding: 6px 8px; font: inherit; color: inherit;
      background: transparent; white-space: pre-wrap; overflow-wrap: anywhere;
    }
    /* A picture cell: the picture (or a picture glyph) and the words to choose one; the whole cell is the button. */
    button.cell-picture {
      flex: 1; display: flex; align-items: center; gap: 8px; box-sizing: border-box; width: 100%; min-height: 2.2em;
      border: 0; margin: 0; padding: 4px 8px; font: inherit; color: inherit; background: transparent; cursor: pointer; text-align: left;
    }
    button.cell-picture:hover { background: var(--juel-hover, #f0f0f0); }
    .picture-thumb { flex: none; width: 32px; height: 32px; object-fit: cover; border-radius: var(--juel-radius-sm, 4px); }
    .picture-none { display: inline-flex; align-items: center; justify-content: center; border: 1px dashed var(--juel-border, #ccc); }
    .picture-none .tool-icon { display: inline-block; width: 16px; height: 16px; background: currentColor;
      -webkit-mask: var(--icon) center / contain no-repeat; mask: var(--icon) center / contain no-repeat; }
    .picture-words { color: var(--juel-text-muted, #555); font-size: 0.9em; }
    .cell-input:focus { outline: 2px solid var(--juel-accent, var(--primary, #007bff)); outline-offset: -2px; }
    td.tools, th.tools { border: 0; background: none; width: 1%; white-space: nowrap; }
    tfoot td.tools { padding-top: 2px; }
    button.add, button.remove {
      font: inherit; line-height: 1; cursor: pointer; border-radius: var(--juel-radius-sm, 4px);
      border: 1px solid var(--juel-border, #ccc); background: var(--juel-surface, #fff); color: var(--juel-text, inherit);
      min-width: 1.6em; min-height: 1.6em; padding: 0 4px;
    }
    button.add:hover, button.remove:hover { background: var(--juel-hover, #f0f0f0); }
    button.add:focus-visible, button.remove:focus-visible { outline: 2px solid var(--juel-accent, #007bff); outline-offset: 1px; }
    button.add { color: var(--juel-add, inherit); }
    button.add .tool-icon, button.remove .tool-icon { display: inline-block; width: 14px; height: 14px; vertical-align: -2px; background: currentColor;
      -webkit-mask: var(--icon) center / contain no-repeat; mask: var(--icon) center / contain no-repeat; }
    button.remove { visibility: hidden; }
    button.remove:hover { color: var(--juel-danger, #b42318); }
    button.remove:disabled { display: none; }
    th.edit-heading:hover button.remove, th.edit-heading:focus-within button.remove,
    tr:hover button.remove-row, tr:focus-within button.remove-row { visibility: visible; }
    th.edit-heading button.remove-column { margin-right: 4px; }
    /* On a touch screen (a coarse pointer) the add and remove buttons and each cell are 44 px targets (WCAG 2.5.5, as
       juel-menu-item's rows); a mouse keeps the compact table. With no hover there, a row's remove button shows while
       one of its cells has focus (the :focus-within rule above). */
    /* Reorder: a grip on each body row, dragged by a mouse, pen or finger (pointer events, so touch works); the
       row being moved fades and a line shows where it will land. */
    button.move-row {
      font: inherit; line-height: 1; cursor: grab; touch-action: none; border: 0; background: none; color: var(--juel-text-muted, #777);
      min-width: 1.6em; min-height: 1.6em; padding: 0 2px; border-radius: var(--juel-radius-sm, 4px);
    }
    button.move-row:hover { background: var(--juel-hover, #f0f0f0); }
    button.move-row:disabled { display: none; }
    button.move-row .tool-icon { display: inline-block; width: 14px; height: 14px; vertical-align: -2px; background: currentColor;
      -webkit-mask: var(--icon) center / contain no-repeat; mask: var(--icon) center / contain no-repeat; }
    tr.dragged { opacity: 0.5; }
    tr.drop-above td:not(.tools) { box-shadow: inset 0 3px 0 var(--juel-accent, #007bff); }
    tr.drop-below td:not(.tools) { box-shadow: inset 0 -3px 0 var(--juel-accent, #007bff); }
    @media (pointer: coarse) {
      button.add, button.remove, button.move-row { min-width: 44px; min-height: 44px; }
      .cell-input { min-height: 44px; }
    }
    td.empty {
      text-align: center;
      color: var(--secondary, #6c757d);
      padding: 1.5em 8px;
    }
  `;

  render() {
    if (this.editable) return this.renderEditable();
    const hasCustomColumns = this.columns && this.columns.length > 0;
    // Allow columns without a field property (unbound columns)
    const columns = hasCustomColumns
      ? this.columns!.map(el => el.field || '') // Keep empty string for unbound columns
      : this.data.length > 0 ? Object.keys(this.data[0]) : [];
    const interactive = this.interactive;
    // Keep the roving tab stop inside the table when rows come and go.
    const roving = Math.max(0, Math.min(this.focusedRow, this.data.length - 1));
    // Indices into `data` in display order; `position` below is a row's place on screen.
    const order = this.displayOrder();
    const span = Math.max(1, columns.length + (this.selection === SelectionMode.Check ? 1 : 0));

    const cell = (row: Record<string, any>, index: number, field: string, content: unknown) => html`
      <td
        @click=${(event: Event) => {
          if (this.selection !== SelectionMode.Check && this.selection !== SelectionMode.None) {
            this.handleRowClick(row, index, event);
          }
          this.handleCellClick(row, field, event);
          if (interactive) { this.focusedRow = order.indexOf(index); this.activateRow(row, index); }
        }}
      >${content}</td>`;

    return html`
      <table>
        <thead>
          <tr>
            ${this.selection === SelectionMode.Check ? html`<th></th>` : ''}
            ${hasCustomColumns
              ? this.columns!.map(col => this.renderHeader(col.field, col.header || col.field || '', col))
              : columns.map(col => this.renderHeader(col, col))}
          </tr>
        </thead>
        <tbody>
          ${order.length === 0 ? html`
            <tr class="empty-row"><td class="empty" colspan=${span}><slot name="empty">${this.emptyText}</slot></td></tr>
          ` : ''}
          ${order.map((index, position) => {
            const row = this.data[index];
            return html`
            <tr
              class="${this.selectedRows.has(index) ? 'selected' : ''} ${interactive ? 'interactive' : ''}"
              tabindex=${ifDefined(interactive ? (position === roving ? 0 : -1) : undefined)}
              aria-selected=${ifDefined(this.selection === SelectionMode.None ? undefined : this.selectedRows.has(index))}
              @focus=${() => { if (interactive) this.focusedRow = position; }}
              @keydown=${(event: KeyboardEvent) => { if (interactive) this.handleRowKeydown(row, index, position, event); }}
            >
              ${this.selection === SelectionMode.Check ? html`
                <td>
                  <input
                    type="checkbox"
                    .checked=${this.selectedRows.has(index)}
                    @change=${(event: Event) => this.handleCheckboxChange(index, event)}
                  />
                </td>
              ` : ''}
              ${hasCustomColumns
                ? this.columns!.map(columnEl => {
                    const template = columnEl.template;
                    const field = columnEl.field;
                    return cell(row, index, field, template
                      ? this.renderCellTemplate(template, row)
                      : (field ? row[field] : ''));
                  })
                : columns.map(col => cell(row, index, col, row[col]))
              }
            </tr>
          `;
          })}
        </tbody>
      </table>
      <slot name="columns" hidden></slot>
    `;
  }
}

@customElement('juel-column')
export class JuelColumn extends LitElement {
  @property({ type: String }) field = '';
  @property({ type: String }) header = '';
  /** Sort by this column (see juel-table). */
  @property({ type: Boolean }) sortable = false;
  /** How to order this column's values; the default is compareCells. */
  @property({ attribute: false }) compare: CellCompare | null = null;

    @queryAssignedElements({ flatten: true })
  private _assignedElements?: HTMLElement[];

  get template(): HTMLTemplateElement | null {
    if (!this._assignedElements) return null;
    return this._assignedElements.find(
      el => el instanceof HTMLTemplateElement
    ) as HTMLTemplateElement | null;
  }

  render() {
    return html`<slot></slot>`;
  }
}
