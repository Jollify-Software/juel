// <juel-shape-presets>: the shape editor's drop-down of ready-made shapes, as small pictures under their groups' names.
// `groups` is the list (`shapePresets.ts`), `value` the chosen one's id; choosing one fires `value-changed` `{ value }`.
// The list is a native popover, so it sits above a modal dialog and closes on Escape or a click outside. The arrow keys
// move through it by where the pictures are, across the groups, and Enter chooses.
import { css, html, LitElement, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { computePosition, flip, offset, shift, size } from '@floating-ui/dom';
import { readPreset, type Preset, type PresetGroup } from './shapePresets';

/** A shape's own box with a little room round it, as a `viewBox`. */
const viewBoxes = new WeakMap<Preset, string>();
function viewBoxOf(preset: Preset): string {
    let found = viewBoxes.get(preset);
    if (found === undefined) {
        const box = readPreset(preset)?.box ?? { x: 0, y: 0, w: 100, h: 100 };
        const room = Math.max(box.w, box.h) * 0.06;
        found = `${box.x - room} ${box.y - room} ${box.w + room * 2} ${box.h + room * 2}`;
        viewBoxes.set(preset, found);
    }
    return found;
}

@customElement('juel-shape-presets')
export class JuelShapePresets extends LitElement {
    static styles = css`
        :host { display: inline-block; }
        button { font: inherit; color: inherit; cursor: pointer; }
        button:focus-visible { outline: 2px solid var(--juel-accent, #3b6fd8); outline-offset: 1px; }
        .trigger {
            display: inline-flex; align-items: center; gap: 6px; padding: 3px 6px; min-height: 28px; box-sizing: border-box;
            border: 1px solid var(--juel-border, #ced4da); border-radius: var(--juel-radius-sm, 4px); background: var(--juel-surface, #fff);
        }
        .trigger .picture { width: 18px; height: 18px; }
        .chevron { width: 10px; height: 10px; fill: none; stroke: currentColor; stroke-width: 2; opacity: 0.6; }
        .panel {
            position: fixed; inset: auto; margin: 0; padding: 8px; box-sizing: border-box; width: min(20rem, 94vw); overflow-y: auto;
            border: 1px solid var(--juel-border, #ced4da); border-radius: var(--juel-radius-md, 6px);
            background: var(--juel-surface, #fff); color: var(--juel-text, #212529);
            box-shadow: 0 6px 20px rgb(0 0 0 / 0.25); font: inherit; font-size: 0.8125rem;
        }
        .heading { margin: 8px 2px 4px; font-weight: 600; opacity: 0.75; }
        [role="group"]:first-child .heading { margin-top: 0; }
        .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(34px, 1fr)); gap: 2px; }
        [role="option"] {
            display: flex; align-items: center; justify-content: center; height: 36px; padding: 5px;
            border: 0; border-radius: var(--juel-radius-sm, 4px); background: none;
        }
        [role="option"]:hover { background: color-mix(in srgb, currentColor 10%, transparent); }
        [role="option"][aria-selected="true"] { background: var(--juel-selection, #dde8ff); }
        .picture { display: block; width: 100%; height: 100%; object-fit: contain; }
        svg.picture { fill: currentColor; }
    `;

    @property({ attribute: false }) groups: readonly PresetGroup[] = [];
    /** The chosen shape's id. */
    @property({ type: String }) value = '';
    /** Names the button and the list for assistive tech. */
    @property({ type: String }) label = 'Shape';

    @state() private open = false;
    @query('.panel') private panel!: HTMLElement;
    @query('.trigger') private trigger!: HTMLElement;

    /** Whether the list is showing. */
    get isOpen() { return this.open; }

    override focus(options?: FocusOptions) { this.trigger?.focus(options); }

    private async toggle() {
        if (this.open) { this.panel.hidePopover(); return; }
        this.open = true;
        await this.updateComplete;
        this.panel.showPopover();
        const { x, y } = await computePosition(this.trigger, this.panel, {
            strategy: 'fixed', placement: 'bottom-start',
            middleware: [offset(4), flip(), shift({ padding: 8 }), size({ padding: 8, apply: ({ availableHeight, elements }) => { elements.floating.style.maxHeight = `${Math.max(160, Math.min(420, availableHeight))}px`; } })],
        });
        Object.assign(this.panel.style, { left: `${x}px`, top: `${y}px` });
        const chosen = this.options.find(o => o.dataset.id === this.value) ?? this.options[0];
        chosen?.focus();
        chosen?.scrollIntoView({ block: 'nearest' });
    }

    private get options() { return [...this.renderRoot.querySelectorAll<HTMLElement>('[role="option"]')]; }

    private choose(value: string) {
        this.panel.hidePopover();
        if (value !== this.value) {
            this.value = value;
            this.dispatchEvent(new CustomEvent('value-changed', { detail: { value }, bubbles: true, composed: true }));
        }
        this.trigger.focus();
    }

    private onToggle = (e: Event) => { if ((e as ToggleEvent).newState === 'closed') this.open = false; };

    private onKeydown = (e: KeyboardEvent) => {
        // The editor's keys (V, Delete, the arrows) are for the drawing, not for this list.
        e.stopPropagation();
        const options = this.options, at = options.indexOf(e.composedPath()[0] as HTMLElement);
        if (at < 0) return;
        const to = e.key === 'ArrowRight' ? options[at + 1] : e.key === 'ArrowLeft' ? options[at - 1]
            : e.key === 'Home' ? options[0] : e.key === 'End' ? options[options.length - 1]
            : e.key === 'ArrowDown' ? this.inNextRow(options, at, 1) : e.key === 'ArrowUp' ? this.inNextRow(options, at, -1) : null;
        if (to === null) return;
        e.preventDefault();
        to?.focus();
    };

    /** The picture nearest above or below: the groups have different numbers of shapes, so counting columns would miss. */
    private inNextRow(options: HTMLElement[], at: number, way: 1 | -1): HTMLElement | undefined {
        const from = options[at].getBoundingClientRect();
        const places = options.map(option => ({ option, box: option.getBoundingClientRect() })).filter(p => (p.box.top - from.top) * way > 1);
        const row = Math.min(...places.map(p => (p.box.top - from.top) * way));
        return places.filter(p => (p.box.top - from.top) * way < row + 1)
            .sort((a, b) => Math.abs(a.box.left - from.left) - Math.abs(b.box.left - from.left))[0]?.option;
    }

    private picture(preset: Preset) {
        // A file is shown as a picture, never put in the page: nothing in it can run or fetch.
        return preset.svg !== undefined
            ? html`<img class="picture" alt="" draggable="false" src=${`data:image/svg+xml;charset=utf-8,${encodeURIComponent(preset.svg)}`}>`
            : html`<svg class="picture" viewBox=${viewBoxOf(preset)} aria-hidden="true"><path fill-rule="evenodd" d=${preset.d ?? ''}></path></svg>`;
    }

    override render() {
        const chosen = this.groups.flatMap(g => g.shapes).find(s => s.id === this.value);
        return html`<button type="button" class="trigger" aria-haspopup="listbox" aria-expanded=${String(this.open)}
                aria-label=${`${this.label}: ${chosen?.name ?? 'none'}`} title="Choose a shape" @click=${() => void this.toggle()}>
                ${chosen ? this.picture(chosen) : nothing}<span>${chosen?.name ?? 'Choose'}</span>
                <svg class="chevron" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4L6 8L10 4"></path></svg>
            </button>
            <div class="panel" popover="auto" role="listbox" aria-label=${this.label} @toggle=${this.onToggle} @keydown=${this.onKeydown}>
                ${this.open ? this.groups.filter(g => g.shapes.length).map(g => html`<div role="group" aria-label=${g.name || this.label}>
                    ${g.name ? html`<div class="heading" aria-hidden="true">${g.name}</div>` : nothing}
                    <div class="grid" role="presentation">${g.shapes.map(s => html`<button type="button" role="option" data-id=${s.id} aria-label=${s.name} title=${s.name}
                        tabindex="-1" aria-selected=${String(s.id === this.value)} @click=${() => this.choose(s.id)}>${this.picture(s)}</button>`)}</div>
                </div>`) : nothing}
            </div>`;
    }
}

declare global {
    interface HTMLElementTagNameMap { 'juel-shape-presets': JuelShapePresets }
}
