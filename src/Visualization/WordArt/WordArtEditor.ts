// `<juel-word-art-editor>` (WORD-ART-PLAN.md §3, WA2): the Word art dialog's body. Words, a font, a shape with a
// "how much" slider, a colour, an outline and a shadow, with the picture drawn live beside them. Keyboard and touch
// alike: every part is a real form control or a radio group the arrow keys move through, and each target is at least
// 44 px tall (Sue's tablet). The labels are plain words.
//
// The host gives the font list (`fonts`) and the fonts' outlines (`fontFor`: the Jollify app shapes with HarfBuzz, as
// the `wordArt` module expects), as the Style panel's font lists do. Each change sends `word-art-change` with the
// recipe and the picture (`renderWordArt`'s SVG, which carries the recipe, so Edit can reopen it with `readWordArt`).
//
// Part 1 (night 47): words, font, shape and how much, colour, outline, shadow. Part 2: the other finishes a second
// outline, a blend into a second colour, stripes, a glow and a 3D edge, each on or off with its colour. WA3: the
// picture fill. The editor has no picture chooser of its own: "Fill with a picture…" sends `picture-requested`
// `{ href }` (the picture now, or ''), and the host opens its own chooser and answers with `setPicture(href)` (best a
// `data:` address: a Word art is shown as a picture, and a picture can't fetch another file), as `juel-table`'s
// picture cells do. WA5: ready-made styles and a brand's colours (§3 points 5–6), both given by the host (`styles`,
// `brands`): a style is a font, a shape and a finish under a plain name, and choosing one keeps her words; a brand's
// button sets the fill and the outline to its colours (fixed in the picture: a picture can't read the page's colours).
import { css, html, LitElement, nothing, PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { unsafeSVG } from 'lit/directives/unsafe-svg.js';
import { renderWordArt, WordArtShadows, WordArtShapes, type WordArtFont, type WordArtRecipe, type WordArtShadow,
    type WordArtShape } from './wordArt';

/** The shapes' names as people read them (§3, point 3). */
export const WordArtShapeNames: Record<WordArtShape, string> = {
    'straight': 'Straight', 'arch-up': 'Arch up', 'arch-down': 'Arch down', 'circle': 'Circle', 'wave': 'Wave',
    'flag': 'Flag', 'slant-up': 'Slant up', 'slant-down': 'Slant down', 'bulge': 'Bulge', 'pinch': 'Pinch',
    'fade-away': 'Fade away', 'stairs': 'Stairs',
};

/** The shadows' names as people read them. */
export const WordArtShadowNames: Record<WordArtShadow, string> = { hard: 'Hard', block: 'Long block', soft: 'Soft' };

/** A new Word art's recipe before anything is chosen. */
export const DefaultWordArtRecipe: WordArtRecipe = { lines: ['Your words'], font: '', shape: 'straight', amount: 0.5, fill: '#1f5f8b' };

/** A ready-made style (§3 point 5): a font, a shape and a finish together, under a plain name ("Fairground"). Choosing
 *  it gives the Word art all of its look and keeps the words (a picture fill goes: a style is its own finish). */
export interface WordArtStyle {
    name: string;
    look: Omit<WordArtRecipe, 'lines' | 'picture'>;
    /** What it's for (the host's themed font set, "Circus and fairground"): said with its name when pointed at. */
    group?: string;
}

/** A brand's colours for "Colours from …" (§3 point 6): `main` fills the letters, `second` outlines them. */
export interface WordArtBrand {
    name: string;
    main: string;
    second?: string;
}

/** `recipe` in `style`: the style's whole look, the recipe's words. */
export function applyWordArtStyle(recipe: WordArtRecipe, style: WordArtStyle): WordArtRecipe {
    return { ...JSON.parse(JSON.stringify(style.look)), lines: [...recipe.lines] } as WordArtRecipe;
}

/** Whether `recipe` looks exactly as `style` does (its words aside): the style shown as chosen. */
export function wordArtHasStyle(recipe: WordArtRecipe, style: WordArtStyle): boolean {
    const { lines: _lines, picture, ...look } = recipe;
    return !picture && canonical(look) === canonical(style.look);
}

/** `recipe` in `brand`'s colours: the fill its main colour, an outline (on, if it was off) its second colour or white,
 *  a blend's far colour its second colour too. Everything else stays. */
export function applyBrandColours(recipe: WordArtRecipe, brand: WordArtBrand): WordArtRecipe {
    const second = brand.second ?? '#ffffff';
    return {
        ...recipe,
        fill: brand.main,
        outline: { colour: second, width: recipe.outline?.width ?? OutlineWidth },
        ...(recipe.gradient ? { gradient: { ...recipe.gradient, to: second } } : {}),
    };
}

/** JSON with every object's keys in order, so two looks compare by what they hold. */
function canonical(value: unknown): string {
    return JSON.stringify(value, (_key, v) => v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) : v);
}

/** An outline's and a shadow's sizes when they're first turned on, in ems. */
const OutlineWidth = 0.03;
const ShadowOffset = 0.06;

export type WordArtFontSource = (family: string) => WordArtFont | null | Promise<WordArtFont | null>;

@customElement('juel-word-art-editor')
export class JuelWordArtEditor extends LitElement {
    static styles = css`
        :host { display: block; font-family: inherit; color: inherit; }
        .layout { display: grid; grid-template-columns: minmax(16rem, 22rem) 1fr; gap: 1rem; align-items: start; }
        @media (max-width: 700px) { .layout { grid-template-columns: 1fr; } .preview { order: -1; } }
        .controls { display: flex; flex-direction: column; gap: 0.75rem; }
        label, .group-label { display: block; font-weight: 600; margin-bottom: 0.25rem; }
        textarea, select, input[type=range] { width: 100%; box-sizing: border-box; font: inherit; }
        textarea, select { min-height: 44px; padding: 0.4rem; }
        input[type=range] { min-height: 44px; }
        input[type=color] { width: 44px; height: 44px; padding: 2px; }
        .row { display: flex; align-items: center; gap: 0.5rem; min-height: 44px; }
        .row label { margin: 0; font-weight: normal; min-height: 44px; display: flex; align-items: center; }
        .row input[type=checkbox] { width: 22px; height: 22px; }
        .shapes { display: grid; grid-template-columns: repeat(auto-fill, minmax(5.5rem, 1fr)); gap: 0.35rem; }
        .shapes button { min-height: 44px; display: flex; flex-direction: column; align-items: center; gap: 0.15rem;
            padding: 0.3rem; font: inherit; font-size: 0.85em; background: transparent; color: inherit;
            border: 1px solid currentColor; border-radius: 0.4rem; cursor: pointer; opacity: 0.8; }
        .shapes button[aria-checked=true] { opacity: 1; outline: 3px solid var(--juel-accent, #1f5f8b); outline-offset: 1px; font-weight: 600; }
        .shapes button:focus-visible { outline: 3px solid var(--juel-focus, #e07a00); outline-offset: 2px; }
        .shapes .thumb { height: 1.6rem; width: 100%; display: flex; justify-content: center; }
        .shapes .thumb svg { height: 100%; width: auto; max-width: 100%; }
        .preview { min-height: 12rem; display: flex; align-items: center; justify-content: center; padding: 1rem;
            border: 1px dashed currentColor; border-radius: 0.5rem; }
        .preview svg { max-width: 100%; max-height: 24rem; height: auto; }
        .note { opacity: 0.8; margin: 0; }
        .picture-fill button { min-height: 44px; font: inherit; padding: 0.3rem 0.7rem; cursor: pointer; }
        .picture-fill .picture-thumb { width: 44px; height: 44px; object-fit: cover; border-radius: 0.25rem; }
        details.styles-box > summary { min-height: 44px; display: flex; align-items: center; font-weight: 600; cursor: pointer; }
        .styles { display: grid; grid-template-columns: repeat(auto-fill, minmax(5rem, 1fr)); gap: 0.3rem; }
        .styles button { min-height: 44px; display: flex; flex-direction: column; align-items: center; gap: 0.1rem;
            padding: 0.25rem; font: inherit; font-size: 0.8em; line-height: 1.15; color: inherit; cursor: pointer;
            background: var(--juel-word-art-style-background, rgba(127, 127, 127, 0.14));
            border: 1px solid transparent; border-radius: 0.4rem; }
        .styles button[aria-checked=true] { outline: 3px solid var(--juel-accent, #1f5f8b); outline-offset: 1px; font-weight: 600; }
        .styles button:focus-visible { outline: 3px solid var(--juel-focus, #e07a00); outline-offset: 2px; }
        .styles .thumb { height: 1.8rem; width: 100%; display: flex; justify-content: center; align-items: center; }
        .styles .thumb svg { height: 100%; width: auto; max-width: 100%; }
        .brands { display: flex; flex-wrap: wrap; gap: 0.35rem; }
        .brands button { min-height: 44px; font: inherit; padding: 0.3rem 0.7rem; cursor: pointer; display: flex; align-items: center; gap: 0.4rem; }
        .brands .swatch { width: 1.1rem; height: 1.1rem; border-radius: 50%; border: 2px solid; box-sizing: border-box; }
    `;

    /** The font families to offer, as the font lists name them. */
    @property({ attribute: false }) fonts: string[] = [];
    /**
     * The font list as a `juel-select`'s data instead (grouped by `children`, each item's `style` drawing it in itself,
     * searchable), as the host's other font lists are: each item's `value` is a family name. Used in place of `fonts`'
     * plain list when given; `fonts` should still list the families, the first being the one a new Word art starts in.
     */
    @property({ attribute: false }) fontItems: unknown[] | null = null;
    /** Gives a family's outlines. Without it, or without the font, the picture waits. */
    @property({ attribute: false }) fontFor: WordArtFontSource | null = null;
    /** Ready-made styles to offer above the font (§3 point 5), in order. */
    @property({ attribute: false }) styles: WordArtStyle[] = [];
    /** Brands whose colours a button sets (§3 point 6): "Colours from Hope". None, no buttons. */
    @property({ attribute: false }) brands: WordArtBrand[] = [];
    /** The Word art being made. Set it to open one (`readWordArt` of a saved picture). */
    @property({ attribute: false }) recipe: WordArtRecipe = { ...DefaultWordArtRecipe };

    @state() private font: WordArtFont | null = null;
    @state() private fontState: 'none' | 'loading' | 'ready' | 'missing' = 'none';
    private loadingFamily = '';
    private thumbs = new Map<string, string>();
    /** The styles' fonts, by family (null: that font can't be had); their pictures, by style name. */
    private styleFonts = new Map<string, WordArtFont | null>();
    private styleThumbs = new Map<string, string>();
    @state() private styleFontsReady = 0;

    /** The picture as it stands (an SVG with the recipe inside), or '' while there's no font. */
    get svg(): string {
        return this.font ? renderWordArt(this.recipe, this.font) : '';
    }

    protected willUpdate(changed: PropertyValues): void {
        if ((changed.has('fonts') || changed.has('recipe')) && !this.recipe.font && this.fonts.length)
            this.recipe = { ...this.recipe, font: this.fonts[0] };
        if (changed.has('styles') || changed.has('fontFor')) this.loadStyleFonts();
        if (changed.has('recipe') || changed.has('fontFor')) {
            const family = this.recipe.font;
            if (family !== this.loadingFamily || changed.has('fontFor')) this.loadFont(family);
        }
    }

    private async loadFont(family: string): Promise<void> {
        this.loadingFamily = family;
        this.thumbs.clear();
        if (!family || !this.fontFor) { this.font = null; this.fontState = 'none'; return; }
        this.font = null;
        this.fontState = 'loading';
        let font: WordArtFont | null = null;
        try { font = await this.fontFor(family); } catch { font = null; }
        if (this.loadingFamily !== family) return;
        this.font = font;
        this.fontState = font ? 'ready' : 'missing';
        if (font) this.changed();
    }

    /** Each style's font, once, so its button can show its name drawn in its own look. */
    private loadStyleFonts(): void {
        if (this.styleFontsFor !== this.fontFor) { this.styleFonts.clear(); this.styleThumbs.clear(); this.styleFontsFor = this.fontFor; }
        const source = this.fontFor;
        if (!source) return;
        for (const family of new Set(this.styles.map(s => s.look.font))) {
            if (this.styleFonts.has(family)) continue;
            this.styleFonts.set(family, null);
            Promise.resolve().then(() => source(family)).catch(() => null).then(font => {
                if (this.fontFor !== source || !font) return;
                this.styleFonts.set(family, font);
                this.styleFontsReady++;
            });
        }
    }
    private styleFontsFor: WordArtFontSource | null = null;

    private styleThumb(style: WordArtStyle): string {
        const font = this.styleFonts.get(style.look.font);
        if (!font) return '';
        let svg = this.styleThumbs.get(style.name);
        if (svg === undefined) {
            try { svg = renderWordArt({ ...style.look, lines: [style.name] } as WordArtRecipe, font); } catch { svg = ''; }
            this.styleThumbs.set(style.name, svg);
        }
        return svg;
    }

    /** Gives the Word art `style`'s look, keeping her words. */
    chooseStyle(style: WordArtStyle): void {
        this.recipe = applyWordArtStyle(this.recipe, style);
        // A new font: the picture follows when it's loaded (loadFont sends the change); the same font, now.
        if (this.recipe.font === this.loadingFamily && this.font) this.changed();
    }

    private onStyleKey(e: KeyboardEvent): void {
        const styles = this.styles, last = styles.length - 1;
        if (last < 0) return;
        const index = Math.max(0, styles.findIndex(s => (e.target as HTMLElement).dataset.style === s.name));
        const next = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (index === last ? 0 : index + 1)
            : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (index === 0 ? last : index - 1)
            : e.key === 'Home' ? 0 : e.key === 'End' ? last : -1;
        if (next < 0) return;
        e.preventDefault();
        this.chooseStyle(styles[next]);
        this.updateComplete.then(() => [...this.renderRoot.querySelectorAll<HTMLButtonElement>('.styles button')]
            .find(b => b.dataset.style === styles[next].name)?.focus());
    }

    private renderStyles() {
        if (!this.styles.length) return nothing;
        const r = this.recipe;
        const chosen = this.styles.findIndex(s => wordArtHasStyle(r, s));
        return html`<details class="styles-box" open>
            <summary id="styles-label">Ready-made styles</summary>
            <div class="styles" role="radiogroup" aria-labelledby="styles-label" @keydown=${this.onStyleKey}>
                ${this.styles.map((s, i) => {
                    const picture = this.styleThumb(s);
                    return html`<button type="button" role="radio" data-style=${s.name} title=${s.group ? `${s.name}: ${s.group}` : s.name}
                        aria-checked=${i === chosen ? 'true' : 'false'} tabindex=${i === (chosen < 0 ? 0 : chosen) ? 0 : -1}
                        @click=${() => this.chooseStyle(s)}>
                        <span class="thumb" aria-hidden="true">${picture ? unsafeSVG(picture) : nothing}</span>
                        <span>${s.name}</span></button>`;
                })}
            </div>
        </details>`;
    }

    private renderBrands() {
        if (!this.brands.length) return nothing;
        return html`<div class="brands">
            ${this.brands.map(b => html`<button type="button" class="brand-colours"
                @click=${() => { const { fill, outline, gradient } = applyBrandColours(this.recipe, b); this.set({ fill, outline, gradient }); }}>
                <span class="swatch" aria-hidden="true" style=${`background:${b.main};border-color:${b.second ?? '#ffffff'}`}></span>
                Colours from ${b.name}</button>`)}
        </div>`;
    }

    private set(over: Partial<WordArtRecipe>): void {
        this.recipe = { ...this.recipe, ...over };
        if (!('font' in over)) this.changed();
    }

    /** The host's answer to `picture-requested`: fill the letters with this picture, or take it away (''/null). */
    setPicture(href: string | null): void {
        this.set({ picture: href ? { href } : undefined });
    }

    /** Takes the picture away, and keeps the keyboard on "Fill with a picture…" (its own button is gone). */
    private takePictureAway(): void {
        this.setPicture(null);
        this.updateComplete.then(() => this.renderRoot.querySelector<HTMLButtonElement>('#picture')?.focus());
    }

    private requestPicture(): void {
        this.dispatchEvent(new CustomEvent('picture-requested', {
            detail: { href: this.recipe.picture?.href ?? '' }, bubbles: true, composed: true,
        }));
    }

    private changed(): void {
        this.dispatchEvent(new CustomEvent('word-art-change', {
            detail: { recipe: this.recipe, svg: this.svg }, bubbles: true, composed: true,
        }));
    }

    private thumb(shape: WordArtShape): string {
        if (!this.font) return '';
        let svg = this.thumbs.get(shape);
        if (svg === undefined) {
            svg = renderWordArt({ lines: ['Abc'], font: this.recipe.font, shape, amount: 0.6, fill: 'currentColor' }, this.font);
            this.thumbs.set(shape, svg);
        }
        return svg;
    }

    private onShapeKey(e: KeyboardEvent): void {
        const index = WordArtShapes.indexOf(this.recipe.shape), last = WordArtShapes.length - 1;
        const next = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (index === last ? 0 : index + 1)
            : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (index === 0 ? last : index - 1)
            : e.key === 'Home' ? 0 : e.key === 'End' ? last : -1;
        if (next < 0) return;
        e.preventDefault();
        this.set({ shape: WordArtShapes[next] });
        this.updateComplete.then(() => this.renderRoot.querySelector<HTMLButtonElement>(`.shapes button[data-shape="${WordArtShapes[next]}"]`)?.focus());
    }

    /** A finish that is on or off, with its colour beside it when on (its other sizes keep their first values). */
    private finish<T extends { colour: string }>(id: string, label: string, value: T | undefined, first: T, put: (v: T | undefined) => void) {
        return html`<div class="row">
            <input id=${id} type="checkbox" .checked=${!!value}
                @change=${(e: Event) => put((e.target as HTMLInputElement).checked ? { ...first } : undefined)}>
            <label for=${id}>${label}</label>
            ${value ? html`<input id=${`${id}-colour`} type="color" aria-label=${`${label}: colour`} .value=${toHex(value.colour)}
                @input=${(e: Event) => put({ ...value, colour: (e.target as HTMLInputElement).value })}>` : nothing}
        </div>`;
    }

    render() {
        const r = this.recipe;
        const shadowKind = r.shadow?.kind ?? '';
        return html`<div class="layout">
            <div class="controls">
                <div>
                    <label for="words">Words</label>
                    <textarea id="words" rows="2" .value=${r.lines.join('\n')}
                        @input=${(e: Event) => this.set({ lines: (e.target as HTMLTextAreaElement).value.split('\n') })}></textarea>
                </div>
                ${this.renderStyles()}
                <div>
                    ${this.fontItems ? html`<juel-select class="font-list" label="Font" enable-search style-field="style"
                            .data=${this.fontItems} .value=${r.font || null}
                            @value-changed=${(e: Event) => { e.stopPropagation(); const v = (e as CustomEvent<{ value: unknown }>).detail.value; if (typeof v === 'string' && v) this.set({ font: v }); }}></juel-select>`
                    : html`<label for="font">Font</label>
                    <select id="font" @change=${(e: Event) => this.set({ font: (e.target as HTMLSelectElement).value })}>
                        ${this.fonts.map(f => html`<option .value=${f} ?selected=${f === r.font}>${f}</option>`)}
                    </select>`}
                </div>
                <div>
                    <span class="group-label" id="shape-label">Shape</span>
                    <div class="shapes" role="radiogroup" aria-labelledby="shape-label" @keydown=${this.onShapeKey}>
                        ${WordArtShapes.map(s => html`<button type="button" role="radio" data-shape=${s}
                            aria-checked=${s === r.shape ? 'true' : 'false'} tabindex=${s === r.shape ? 0 : -1}
                            @click=${() => this.set({ shape: s })}>
                            ${this.font ? html`<span class="thumb" aria-hidden="true">${unsafeSVG(this.thumb(s))}</span>` : nothing}
                            <span>${WordArtShapeNames[s]}</span></button>`)}
                    </div>
                </div>
                <div>
                    <label for="amount">How much</label>
                    <input id="amount" type="range" min="0" max="100" step="5" .value=${String(Math.round(r.amount * 100))}
                        ?disabled=${r.shape === 'straight'} aria-valuetext=${`${Math.round(r.amount * 100)} out of 100`}
                        @input=${(e: Event) => this.set({ amount: Number((e.target as HTMLInputElement).value) / 100 })}>
                </div>
                <div class="row">
                    <input id="fill" type="color" .value=${toHex(r.fill)}
                        @input=${(e: Event) => this.set({ fill: (e.target as HTMLInputElement).value })}>
                    <label for="fill">Colour</label>
                </div>
                ${this.renderBrands()}
                <div class="row">
                    <input id="outline" type="checkbox" .checked=${!!r.outline}
                        @change=${(e: Event) => this.set({ outline: (e.target as HTMLInputElement).checked ? { colour: '#ffffff', width: OutlineWidth } : undefined })}>
                    <label for="outline">Outline</label>
                    ${r.outline ? html`<input id="outline-colour" type="color" aria-label="Outline colour" .value=${toHex(r.outline.colour)}
                        @input=${(e: Event) => this.set({ outline: { ...r.outline!, colour: (e.target as HTMLInputElement).value } })}>` : nothing}
                </div>
                <div>
                    <label for="shadow">Shadow</label>
                    <div class="row">
                        <select id="shadow" @change=${(e: Event) => {
                            const kind = (e.target as HTMLSelectElement).value as WordArtShadow | '';
                            this.set({ shadow: kind ? { kind, colour: r.shadow?.colour ?? '#00000080', x: ShadowOffset, y: ShadowOffset } : undefined });
                        }}>
                            <option value="" ?selected=${!shadowKind}>None</option>
                            ${WordArtShadows.map(k => html`<option .value=${k} ?selected=${k === shadowKind}>${WordArtShadowNames[k]}</option>`)}
                        </select>
                        ${r.shadow ? html`<input id="shadow-colour" type="color" aria-label="Shadow colour" .value=${toHex(r.shadow.colour)}
                            @input=${(e: Event) => this.set({ shadow: { ...r.shadow!, colour: (e.target as HTMLInputElement).value } })}>` : nothing}
                    </div>
                </div>
                ${r.outline ? this.finish('second-outline', 'Second outline', r.secondOutline, { colour: '#000000', width: OutlineWidth },
                    v => this.set({ secondOutline: v })) : nothing}
                ${this.finish('gradient', 'Blend into a second colour', r.gradient ? { colour: r.gradient.to, angle: r.gradient.angle } : undefined,
                    { colour: '#ffffff', angle: 90 }, v => this.set({ gradient: v ? { to: v.colour, angle: v.angle } : undefined }))}
                <div class="row picture-fill">
                    ${r.picture ? html`<img class="picture-thumb" alt="" src=${r.picture.href}>` : nothing}
                    <button type="button" id="picture" @click=${this.requestPicture}>${r.picture ? 'Change the picture…' : 'Fill with a picture…'}</button>
                    ${r.picture ? html`<button type="button" id="picture-off" @click=${this.takePictureAway}>Take the picture away</button>` : nothing}
                </div>
                ${this.finish('stripes', 'Stripes', r.stripes, { colour: '#ffffff', width: 0.05, angle: 0 }, v => this.set({ stripes: v }))}
                ${this.finish('glow', 'Glow', r.glow, { colour: '#ffd54f', size: 0.05 }, v => this.set({ glow: v }))}
                ${this.finish('edge', '3D edge', r.edge, { colour: '#555555', depth: 0.08, angle: 45 }, v => this.set({ edge: v }))}
            </div>
            <div class="preview" aria-live="polite">
                ${this.fontState === 'ready' ? unsafeSVG(this.svg)
                    : html`<p class="note">${this.fontState === 'loading' ? 'Getting the font ready…'
                        : this.fontState === 'missing' ? 'This font can\'t be used for Word art. Choose another.'
                        : 'Choose a font to see your words.'}</p>`}
            </div>
        </div>`;
    }
}

/** A colour as `#rrggbb` for a colour input (which takes nothing else); an alpha part is dropped. */
export function toHex(colour: string): string {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})([0-9a-f]{2})?$/i.exec(colour.trim());
    if (!m) return '#000000';
    const h = m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1];
    return '#' + h.toLowerCase();
}

declare global {
    interface HTMLElementTagNameMap { 'juel-word-art-editor': JuelWordArtEditor; }
}
