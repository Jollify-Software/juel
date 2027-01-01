import { LitElement, html, css } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { autoUpdate, computePosition, flip, offset, shift, size } from '@floating-ui/dom';
import '../../Buttons/Button/Button';
import { chosenBySearch, filterOptions, flatOptions, nextActive, optionOfValue } from './filterOptions';

/** What an empty list says when its page gives no placeholder of its own. */
const DefaultPlaceholder = 'Choose…';

/** One choice in the searchable list: an option, or the placeholder (no item) standing for no value. */
type Choice = { item: Record<string, any> | undefined; text: string; group: Record<string, any> | undefined };

@customElement('juel-select')
export class JuelSelect extends LitElement {
  @property({ type: String }) label: string = '';
  // Leaves the label's words off the page (a select in a title bar, say); they still name the list for a screen reader.
  @property({ type: Boolean, attribute: 'hide-label' }) hideLabel: boolean = false;
  // An attribute value is JSON when it parses as JSON (value='{"id":1}',
  // value="3"), else a plain string (value="tea"); Lit's own Object
  // converter would turn a plain string into null.
  @property({
    converter: {
      fromAttribute: (v: string | null) => {
        if (v === null) return null;
        try { return JSON.parse(v); } catch { return v; }
      },
      toAttribute: (v: any) => typeof v === 'string' ? v : JSON.stringify(v),
    },
  }) value: any = null;
  @property({ type: Array }) data: Array<any> = [];
  @property({ type: Boolean, attribute: "enable-search" }) enableSearch: boolean = false;
  @property({ type: String, attribute: "text-field" }) textField: string = 'text';
  @property({ type: String, attribute: "value-field" }) valueField: string = 'value';
  @property({ type: String, attribute: "children-field" }) childrenField: string = 'children';
  // An item field holding a style for its option (e.g. a font list in each
  // font). Unset: options are unstyled, as before.
  @property({ type: String, attribute: "style-field" }) styleField: string | undefined;
  // The option for no value. Set, it's always offered, as a way back to none (a style panel's "theme" choice).
  // Unset, "Choose…" shows only while nothing is chosen: once there's a value it isn't offered as a choice
  // beside the real ones (Sue walk, 2026-11-12: "-- Select an option --" in a list that always has a value).
  @property({ type: String }) placeholder: string | undefined;
  // Shows a Clear button next to the list. Off by default: the empty
  // (placeholder) option already clears a value.
  @property({ type: Boolean }) clearable: boolean = false;
  @property({ type: String }) name: string | undefined;
  // One of the options must be chosen: no placeholder, so "Choose…" isn't offered as a choice
  // (a list that always has a value, as "Which package" does). With an empty value nothing shows as chosen.
  @property({ type: Boolean, reflect: true }) required: boolean = false;

  // With `enable-search` the list is one control (P1 #9, Nadia's round 1 #9: "a search box plus a list" was two):
  // a text field that shows the chosen option and, as she types, filters a list that drops down under it.
  @state() private searchTerm: string = '';
  // Whether she has typed since the list opened: until then the field shows the chosen option and nothing is filtered.
  @state() private typing: boolean = false;
  @state() private open: boolean = false;
  // The highlighted choice in the list shown (-1: none).
  @state() private active: number = -1;
  private stopPlacing: (() => void) | undefined;

  @query('select') selectElement!: HTMLSelectElement;
  @query('input[role="combobox"]') private comboInput!: HTMLInputElement;
  @query('.listbox') private listbox!: HTMLElement;

  /** What was typed in the searchable list and left, with nothing in the list like it: said under the field, or it would only vanish. */
  @state() private missed: string = '';

  static styles = css`
    :host {
      display: inline-block;
      font: inherit;
    }

    label {
      display: block;
      margin-bottom: var(--select-label-gap, 3px);
      font-size: var(--select-label-size, 0.75rem);
    }

    .row {
      display: flex;
      align-items: center;
      gap: 0.5em;
    }

    select {
      flex: 1 1 auto;
      min-width: 0;
      width: 100%;
      padding: var(--select-padding, 5px 7px);
      font: inherit;
      color: inherit;
      background: var(--select-background, var(--juel-surface, #fff));
      border: 1px solid var(--border-color, var(--juel-border, #bbb));
      border-radius: var(--juel-radius-sm, 4px);
      box-sizing: border-box;
    }

    select:focus {
      outline: none;
      border-color: var(--juel-focus, #0078d4);
      box-shadow: 0 0 3px rgba(0, 120, 212, 0.5);
    }

    .clear-button {
      --padding: var(--select-padding, 5px 7px);
      --font-size: inherit;
    }

    .combo {
      position: relative;
      flex: 1 1 auto;
      min-width: 0;
      display: flex;
    }

    .combo input {
      flex: 1 1 auto;
      width: 100%;
      min-width: 0;
      margin: 0;
      padding: var(--select-padding, 5px 7px);
      padding-right: 1.8em;
      font: inherit;
      color: inherit;
      background: var(--select-background, var(--juel-surface, #fff));
      border: 1px solid var(--border-color, var(--juel-border, #bbb));
      border-radius: var(--juel-radius-sm, 4px);
      box-sizing: border-box;
      text-overflow: ellipsis;
    }

    .combo input:focus {
      outline: none;
      border-color: var(--juel-focus, #0078d4);
      box-shadow: 0 0 3px rgba(0, 120, 212, 0.5);
    }

    .toggle {
      position: absolute;
      top: 0;
      right: 0;
      bottom: 0;
      /* At least a 24 px target (WCAG 2.5.8): 1.6em was 21 px at the app's sizes. */
      width: max(1.6em, 24px);
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }

    .listbox {
      /* In the top layer (popover), placed under the field by floating-ui. */
      position: fixed;
      inset: auto;
      margin: 0;
      box-sizing: border-box;
      max-height: 20em;
      overflow: auto;
      padding: 4px 0;
      border: 1px solid var(--border-color, var(--juel-border, #bbb));
      border-radius: var(--juel-radius-sm, 4px);
      background: var(--select-background, var(--juel-surface, #fff));
      color: var(--juel-text, CanvasText);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.18);
      font: inherit;
    }

    .group-label {
      padding: 6px 10px 2px;
      font-size: 0.8em;
      font-weight: 600;
      opacity: 0.75;
    }

    [role="option"] {
      padding: 4px 10px;
      min-height: 24px;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      cursor: pointer;
      white-space: nowrap;
    }

    [role="group"] [role="option"] {
      padding-left: 18px;
    }

    [role="option"][aria-selected="true"] {
      font-weight: 600;
    }

    [role="option"].active {
      background: var(--juel-focus, #0078d4);
      color: var(--juel-on-focus, #fff);
    }

    .none {
      padding: 4px 10px;
      font-style: italic;
      opacity: 0.75;
    }

    .missed {
      margin: 4px 0 0;
      font-size: 0.8125rem;
      color: var(--juel-danger, #b42318);
    }
  `;

  disconnectedCallback() {
    super.disconnectedCallback();
    this.closeList();
  }

  /** The choices the searchable list shows now, in order: the placeholder (when offered) and the options that match. */
  private choices(): Choice[] {
    const out: Choice[] = [];
    // While searching, "Choose…" isn't a match for what she typed.
    if (this.showsPlaceholder() && !(this.typing && this.searchTerm.trim())) {
      out.push({ item: undefined, text: this.placeholder ?? DefaultPlaceholder, group: undefined });
    }
    const data = this.typing ? filterOptions(this.data, this.searchTerm, this.textField, this.childrenField) : this.data;
    for (const { item, group } of flatOptions(data, this.childrenField)) {
      out.push({ item, text: String(item[this.textField] ?? ''), group });
    }
    return out;
  }

  /** Where the chosen value is in `choices`, or -1. */
  private chosenIndex(choices: Choice[]): number {
    const want = this.isEmpty() ? undefined : JSON.stringify(this.value);
    return choices.findIndex(c => c.item ? JSON.stringify(c.item[this.valueField]) === want
      : want === undefined);
  }

  /** The words the field shows when she isn't typing: the chosen option's, else the placeholder's (as a hint). */
  private chosenText(): string {
    const item = optionOfValue(this.data, this.isEmpty() ? null : this.value, this.valueField, this.childrenField)
      ?? (this.isEmpty() ? optionOfValue(this.data, this.emptyOption()?.value ?? null, this.valueField, this.childrenField) : undefined);
    if (item) return String(item[this.textField] ?? '');
    // A value with no option of its own (a font that isn't listed) still shows what it is.
    return this.isEmpty() ? '' : String(this.value);
  }

  private openList() {
    if (this.open) return;
    this.open = true;
    this.active = this.chosenIndex(this.choices());
  }

  private closeList() {
    if (this.typing && this.searchTerm.trim() && !this.choices().length) this.missed = this.searchTerm.trim();
    this.stopPlacing?.();
    this.stopPlacing = undefined;
    if (this.listbox && (this.listbox as any).hidePopover && this.listbox.matches(':popover-open')) (this.listbox as any).hidePopover();
    this.open = false;
    this.typing = false;
    this.searchTerm = '';
    this.active = -1;
  }

  private choose(choice: Choice | undefined) {
    if (!choice) return;
    this.value = choice.item ? choice.item[this.valueField] : null;
    this.closeList();
    this.missed = '';
    this.dispatchEvent(new CustomEvent('value-changed', {
      detail: { value: this.value },
      bubbles: true,
      composed: true,
    }));
  }

  private handleComboInput(e: Event) {
    this.searchTerm = (e.target as HTMLInputElement).value || '';
    this.typing = true;
    this.missed = '';
    this.open = true;
    // The one named as typed is highlighted, else the first match, so Enter chooses it.
    const choices = this.choices();
    const named = chosenBySearch(this.data, this.searchTerm, this.textField, this.childrenField);
    this.active = choices.length ? Math.max(0, choices.findIndex(c => c.item === named)) : -1;
  }

  /**
   * The keys of a combobox: Down/Up (and Home, End, PageDown, PageUp while the list is open) move the highlight,
   * opening the list; Enter chooses the highlighted option, else the one named as typed or the first match
   * (`chosenBySearch`), and doesn't submit the form round it; Escape shuts the list without choosing (and goes no
   * further, so the dialog round it stays open); Tab shuts it.
   */
  private handleComboKeydown(e: KeyboardEvent) {
    if (e.isComposing) return;
    const choices = this.choices();
    if (e.key === 'Enter') {
      e.preventDefault();
      if (this.open && this.active >= 0 && this.active < choices.length) { this.choose(choices[this.active]); return; }
      const typed = this.comboInput?.value ?? '';
      if (this.typing && typed.trim()) {
        const item = chosenBySearch(this.data, typed, this.textField, this.childrenField);
        if (item) this.choose({ item, text: String(item[this.textField] ?? ''), group: undefined });
        // Nothing like it: the page may know where else to look (`search-missed` { text }).
        else this.dispatchEvent(new CustomEvent('search-missed', { detail: { text: typed.trim() }, bubbles: true, composed: true }));
        return;
      }
      if (!this.open) this.openList();
      return;
    }
    if (e.key === 'Escape') {
      if (!this.open) return;
      e.preventDefault();
      e.stopPropagation();
      this.closeList();
      this.missed = '';
      return;
    }
    if (e.key === 'Tab') { if (this.open) this.closeList(); return; }
    const vertical = e.key === 'ArrowDown' || e.key === 'ArrowUp';
    if (!this.open && !vertical) return;
    if (e.altKey && vertical) { e.preventDefault(); if (this.open && e.key === 'ArrowUp') this.closeList(); else this.openList(); return; }
    const next = nextActive(this.active, choices.length, e.key);
    if (next === undefined) return;
    e.preventDefault();
    if (!this.open) this.openList();
    this.active = this.open && this.active === -1 && e.key === 'ArrowDown' ? this.chosenIndex(choices) >= 0 ? this.chosenIndex(choices) : 0 : next;
  }

  private handleToggle() {
    if (this.open) this.closeList();
    else { this.openList(); this.comboInput?.focus(); this.comboInput?.select(); }
  }

  /** The click that opens the list picks out the chosen name, so typing searches afresh; a second one places the cursor. */
  private handleComboClick() {
    if (this.open) return;
    this.openList();
    if (!this.typing) this.comboInput?.select();
  }

  private handleComboBlur() {
    if (this.open) this.closeList();
    else if (this.typing) { this.typing = false; this.searchTerm = ''; }
  }

  /** Shows the list in the top layer (above dialogs and anything clipping) and keeps it under the field. */
  private placeList() {
    const list = this.listbox;
    const anchor = this.renderRoot.querySelector('.combo') as HTMLElement | null;
    if (!list || !anchor) return;
    if ((list as any).showPopover && !list.matches(':popover-open')) {
      try { (list as any).showPopover(); } catch { /* not connected */ }
    }
    if (this.stopPlacing) return;
    this.stopPlacing = autoUpdate(anchor, list, () => {
      computePosition(anchor, list, {
        placement: 'bottom-start',
        strategy: 'fixed',
        middleware: [offset(2), flip(), shift({ padding: 4 }), size({
          padding: 4,
          apply({ availableHeight, rects }) {
            Object.assign(list.style, {
              minWidth: `${rects.reference.width}px`,
              maxHeight: `${Math.max(120, Math.min(availableHeight, 320))}px`,
            });
          },
        })],
      }).then(({ x, y }) => Object.assign(list.style, { left: `${x}px`, top: `${y}px` }));
    });
  }

  private handleChange() {
    const selectedOption = this.selectElement.selectedOptions[0];
    // The placeholder option's value is '' (not JSON): it means no value.
    // An option whose own value is '' or null (see emptyOption) reports that value.
    this.value = selectedOption && selectedOption.value !== '' ? JSON.parse(selectedOption.value) : null;
    this.dispatchEvent(new CustomEvent('value-changed', {
      detail: { value: this.value },
      bubbles: true,
      composed: true,
    }));
  }

  // Set the select's value after its options have rendered: bound in the
  // template it would be applied before the options exist, and an option's
  // `selected` attribute stops counting once the user has picked one.
  protected updated() {
    if (this.enableSearch) {
      if (this.open) {
        this.placeList();
        const el = this.renderRoot.querySelector('[role="option"].active') as HTMLElement | null;
        el?.scrollIntoView?.({ block: 'nearest' });
      }
      return;
    }
    if (!this.selectElement) return;
    const empty = this.value === null || this.value === undefined || this.value === '';
    const own = this.emptyOption();
    this.selectElement.value = !empty ? JSON.stringify(this.value) : own ? JSON.stringify(own.value) : '';
    // Required, with no value and no option for none: nothing chosen, rather than the first option seeming to be.
    if (empty && !own && this.required) this.selectElement.selectedIndex = -1;
  }

  private isEmpty(): boolean {
    return this.value === null || this.value === undefined || this.value === '';
  }

  /** Whether the option for no value is listed: see `placeholder`. Never with `required` or an option of its own for none. */
  private showsPlaceholder(): boolean {
    if (this.emptyOption() || this.required) return false;
    return this.placeholder !== undefined || this.isEmpty();
  }

  /**
   * The first option whose own value is empty ('' or null), as "The top level" or "Automatic" is: it
   * stands for no value, so it's shown when the value is empty, and the placeholder is left out.
   * (Before 2026-11-12 the placeholder always came first and hid that option's words.)
   */
  private emptyOption(): { value: '' | null } | undefined {
    const find = (items: Array<Record<string, unknown>>): { value: '' | null } | undefined => {
      for (const item of items ?? []) {
        if (item && this.childrenField in item && Array.isArray(item[this.childrenField])) {
          const inner = find(item[this.childrenField] as Array<Record<string, unknown>>);
          if (inner) return inner;
        } else if (item && (item[this.valueField] === '' || item[this.valueField] === null)) return { value: item[this.valueField] as '' | null };
      }
      return undefined;
    };
    return find(this.data);
  }

  override focus(options?: FocusOptions) {
    (this.comboInput ?? this.selectElement ?? this).focus(options);
  }

  private handleClear() {
    this.missed = '';
    this.value = null;
    if (this.enableSearch) this.closeList();
    const own = this.emptyOption();
    if (this.selectElement) this.selectElement.value = own ? JSON.stringify(own.value) : '';
    this.dispatchEvent(new CustomEvent('value-changed', {
      detail: { value: this.value },
      bubbles: true,
      composed: true,
    }));
  }

  private renderOptionsList(data: Array<any>) {
    return data.map(item => {
      if (this.childrenField in item && Array.isArray(item[this.childrenField])) {
        return html`
          <optgroup label="${item[this.textField]}">
            ${this.renderOptionsList(item[this.childrenField])}
          </optgroup>
        `;
      } else {
        return html`
          <option value='${JSON.stringify(item[this.valueField])}' ?selected="${JSON.stringify(this.value) === JSON.stringify(item[this.valueField])}"
            style=${ifDefined(this.styleField ? item[this.styleField] : undefined)}>
            ${item[this.textField]}
          </option>
        `;
      }
    });
  }

  /** The searchable list (`enable-search`): one combobox field, and its list in a popover. */
  private renderCombo() {
    const choices = this.choices();
    const chosen = this.chosenIndex(choices);
    const chosenItem = optionOfValue(this.data, this.isEmpty() ? null : this.value, this.valueField, this.childrenField);
    const fieldStyle = !this.typing && this.styleField && chosenItem ? chosenItem[this.styleField] : undefined;
    const optionId = (i: number) => `option-${i}`;
    const option = (c: Choice, i: number) => html`<div role="option" id=${optionId(i)}
        class=${i === this.active ? 'active' : ''}
        aria-selected=${i === chosen ? 'true' : 'false'}
        style=${ifDefined(this.styleField && c.item ? c.item[this.styleField] : undefined)}
        @mousedown=${(e: Event) => e.preventDefault()}
        @mousemove=${() => { if (this.active !== i) this.active = i; }}
        @click=${() => this.choose(c)}>${c.text}</div>`;
    // Grouped as the data is: a run of options from the same group sits under its heading.
    const runs: Array<{ group: Record<string, any> | undefined; items: Array<[Choice, number]> }> = [];
    choices.forEach((c, i) => {
      const last = runs[runs.length - 1];
      if (last && last.group === c.group) last.items.push([c, i]);
      else runs.push({ group: c.group, items: [[c, i]] });
    });
    const hasOptions = choices.some(c => c.item);
    return html`
      ${this.label && !this.hideLabel ? html`<label for="combo">${this.label}</label>` : ''}
      <div class="row" part="row">
        <div class="combo" part="combo">
          <input id="combo" type="text" part="select input" role="combobox" autocomplete="off" spellcheck="false"
            aria-expanded=${this.open ? 'true' : 'false'} aria-controls="listbox" aria-autocomplete="list"
            aria-activedescendant=${ifDefined(this.open && this.active >= 0 ? optionId(this.active) : undefined)}
            aria-label=${ifDefined(this.label && this.hideLabel ? this.label : undefined)}
            placeholder=${this.isEmpty() ? (this.placeholder ?? DefaultPlaceholder) : ''}
            title="Type to search, then Enter to choose"
            ?required=${this.required}
            style=${ifDefined(fieldStyle)}
            .value=${this.typing ? this.searchTerm : this.chosenText()}
            @input=${this.handleComboInput}
            @keydown=${this.handleComboKeydown}
            @click=${this.handleComboClick}
            @blur=${this.handleComboBlur} />
          <button class="toggle" part="toggle" type="button" tabindex="-1" aria-hidden="true"
            @mousedown=${(e: Event) => e.preventDefault()} @click=${this.handleToggle}>▾</button>
        </div>
        ${this.clearable ? html`<juel-button type="light" class="clear-button" part="clear" label="Clear" @click="${this.handleClear}"></juel-button>` : ''}
      </div>
      <div id="listbox" class="listbox" part="listbox" role="listbox" popover="manual" ?hidden=${!this.open}
        aria-label=${ifDefined(this.label || undefined)}>
        ${this.open ? html`
          ${runs.map((r, ri) => r.group
            ? html`<div role="group" aria-labelledby=${`group-${ri}`}>
                <div class="group-label" id=${`group-${ri}`} role="presentation">${r.group[this.textField]}</div>
                ${r.items.map(([c, i]) => option(c, i))}
              </div>`
            : r.items.map(([c, i]) => option(c, i)))}
          ${hasOptions ? '' : html`<div class="none">No matches found</div>`}
        ` : ''}
      </div>
      ${this.missed ? html`<p class="missed" part="missed" role="status">“${this.missed}” isn't in this list, so nothing was changed.</p>` : ''}
    `;
  }

  render() {
    if (this.enableSearch) return this.renderCombo();
    const data = this.data;

    return html`
      ${this.label && !this.hideLabel
        ? html`<label for="select-element">${this.label}</label>`
        : ''}
      <div class="row" part="row">
        <select
          id="select-element"
          part="select"
          name=${this.name ?? ''}
          ?required=${this.required}
          aria-label=${ifDefined(this.label && this.hideLabel ? this.label : undefined)}
          @change="${this.handleChange}"
        >
          ${this.showsPlaceholder() ? html`<option value="" ?selected="${this.isEmpty()}">${this.placeholder ?? DefaultPlaceholder}</option>` : ''}
          ${data.length > 0
            ? this.renderOptionsList(data)
            : html`<option disabled>No matches found</option>`}
        </select>
        ${this.clearable ? html`<juel-button type="light" class="clear-button" part="clear" label="Clear" @click="${this.handleClear}"></juel-button>` : ''}
      </div>
    `;
  }
}
