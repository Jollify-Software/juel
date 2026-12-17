// <juel-image-map> / <juel-hotspot>: a picture with places on it you can point at, press and be guided round.
//
//   <juel-image-map src="screen.webp" alt="The presentation screen" width="1600" height="1000" outlines>
//     <juel-hotspot x="12" y="80" w="300" h="760" label="Outline" href="outline/">Every slide, in order.</juel-hotspot>
//     <juel-hotspot x="900" y="40" w="40" h="40" shape="circle" label="Present" active></juel-hotspot>
//   </juel-image-map>
//
// A hotspot's x, y, w and h are in the picture's own pixels (the map's width and height: its natural size), like an
// HTML <map>; the map places each one in percent, so they stay on their places at any size. Each hotspot is a real
// button (or a link, with href) named by its label, so Tab reaches it and a screen reader says it; pointing at it or
// focusing it shows its label. Its content, if any, is what it's for: the map's tour shows it.
//
// - `outlines` on the map: every hotspot shows its outline (and its number, with `numbered`), not only on hover.
// - `active` on a hotspot: a pulsing ring, "press here" (a step-through's current step). map.activate(i) moves it.
// - map.tour(): juel's guide round the hotspots, in order: a spotlight on each and a card with its label and content.
//   map.guideSteps() gives those steps, for a caller's own guide.
// - Events: `hotspot-activate` { index, hotspot, label } when one is pressed (a link still goes where it points).
// - Look: --juel-image-map-ring (colour), --juel-image-map-ring-width, --juel-image-map-label-bg / -text,
//   --juel-image-map-number-bg / -text (the numbers: dark on the ring's colour by default, for contrast), --juel-radius.
//   With reduced motion the ring doesn't pulse.
// Lit only, and the guide: dist/site/image-map.js is small enough for a help site.
import { LitElement, PropertyValues, css, html, nothing } from "lit";
import { customElement, property, query } from "lit/decorators.js";
import { VisualGuide, GuideOptions } from "../../_Modules/Guide/Guide";
import { GuideStepInput } from "../../_Modules/Guide/GuideStep";

/** One place on a <juel-image-map>. */
@customElement("juel-hotspot")
export class Hotspot extends LitElement {
    static styles = css`
        :host { position: absolute; display: block; box-sizing: border-box; z-index: 1; }
        :host([hidden]) { display: none; }
        .area {
            position: absolute; inset: 0; display: block; width: 100%; height: 100%; margin: 0; padding: 0; box-sizing: border-box;
            border: var(--juel-image-map-ring-width, 3px) solid transparent; border-radius: var(--juel-radius-md, 8px);
            background: transparent; cursor: pointer; color: inherit; font: inherit; text-decoration: none;
            transition: border-color .15s, background-color .15s, box-shadow .15s;
        }
        :host([shape=circle]) .area { border-radius: 50%; }
        .area:hover, .area:focus-visible, :host([outlined]) .area {
            border-color: var(--juel-image-map-ring, #F4803C);
            background: color-mix(in srgb, var(--juel-image-map-ring, #F4803C) 12%, transparent);
        }
        .area:focus-visible { outline: 3px solid var(--juel-focus, #F4803C); outline-offset: 3px; }
        :host([active]) .area { border-color: var(--juel-image-map-ring, #F4803C); animation: juel-hotspot-pulse 1.6s ease-out infinite; }
        @keyframes juel-hotspot-pulse {
            0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--juel-image-map-ring, #F4803C) 70%, transparent); }
            70% { box-shadow: 0 0 0 14px transparent; }
            100% { box-shadow: 0 0 0 0 transparent; }
        }
        .number {
            position: absolute; left: -12px; top: -12px; min-width: 24px; height: 24px; padding: 0 6px; box-sizing: border-box; border-radius: 12px;
            display: none; place-items: center; background: var(--juel-image-map-number-bg, var(--juel-image-map-ring, #F4803C)); color: var(--juel-image-map-number-text, #1d1f23);
            font: 700 13px/1 var(--juel-font, system-ui, sans-serif); box-shadow: 0 0 0 2px #fff; pointer-events: none;
        }
        :host([numbered]) .number { display: grid; }
        .label {
            position: absolute; left: 0; top: calc(100% + 8px); z-index: 2; width: max-content; max-width: min(260px, 70vw);
            padding: 6px 10px; border-radius: var(--juel-radius-md, 8px); pointer-events: none;
            background: var(--juel-image-map-label-bg, #1d1f23); color: var(--juel-image-map-label-text, #fff);
            font: 600 13px/1.35 var(--juel-font, system-ui, sans-serif); box-shadow: 0 6px 18px rgba(0, 0, 0, .25);
            /* Hidden, it takes no room: a label past the picture's edge would widen a narrow page. */
            display: none; opacity: 0; transform: translateY(-4px); transition: opacity .15s, transform .15s, display .15s allow-discrete;
        }
        :host([label-place=above]) .label { top: auto; bottom: calc(100% + 8px); transform: translateY(4px); }
        :host([label-align=end]) .label { left: auto; right: 0; }
        :host([label-place=inside]) .label { top: 10px; left: 10px; transform: translateY(4px); }
        :host([label-place=inside][label-align=end]) .label { left: auto; right: 10px; }
        :host(:hover) .label, :host(:focus-within) .label { display: block; opacity: 1; transform: none; }
        @starting-style { :host(:hover) .label, :host(:focus-within) .label { opacity: 0; } }
        :host([no-label]) .label { display: none; }
        @media (prefers-reduced-motion: reduce) { :host([active]) .area { animation: none; box-shadow: 0 0 0 4px color-mix(in srgb, var(--juel-image-map-ring, #F4803C) 35%, transparent); } .label, .area { transition: none; } }
        @media print { .label { display: none; } }
    `;

    /** Where it is, in the picture's own pixels. */
    @property({ type: Number }) x = 0;
    @property({ type: Number }) y = 0;
    @property({ type: Number }) w = 0;
    @property({ type: Number }) h = 0;
    /** `rect` (default) or `circle`. */
    @property({ reflect: true }) shape: "rect" | "circle" = "rect";
    /** Its name: the button's accessible name and the label shown on hover or focus. */
    @property() label = "";
    /** A link: pressing it goes there. */
    @property() href = "";
    /** Its short name for map.activate(name) and the guide (`name="outline"`). */
    @property() name = "";
    /** The pulsing "press here" ring. */
    @property({ type: Boolean, reflect: true }) active = false;
    /** Its number, shown with the map's `numbered`. */
    @property({ type: Number }) number = 0;

    /** Its button or link, to focus. */
    @query(".area") area!: HTMLElement;

    protected updated(changed: PropertyValues): void {
        if (["x", "y", "w", "h", "shape"].some(k => changed.has(k))) this.closest("juel-image-map")?.layout();
    }

    private pressed(e: Event): void {
        const map = this.closest("juel-image-map");
        const index = map ? map.hotspots.indexOf(this) : -1;
        this.dispatchEvent(new CustomEvent("hotspot-activate", { detail: { index, hotspot: this, label: this.label }, bubbles: true, composed: true }));
        if (!this.href) e.preventDefault();
    }

    render() {
        const label = this.label || `Place ${this.number || ""}`.trim();
        // The number is beside the button, not in it: a button showing "3" but named "Files" is a mismatch for people
        // who say a control's name to press it (WCAG 2.5.3).
        const area = this.href
            ? html`<a class="area" part="area" href=${this.href} aria-label=${label} @click=${this.pressed}></a>`
            : html`<button class="area" part="area" type="button" aria-label=${label} @click=${this.pressed}></button>`;
        return html`${area}<span class="number" part="number" aria-hidden="true">${this.number || nothing}</span><span class="label" part="label" aria-hidden="true">${label}</span>`;
    }
}

/** A picture with hotspots on it. */
@customElement("juel-image-map")
export class ImageMap extends LitElement {
    static styles = css`
        :host { display: block; position: relative; }
        :host([hidden]) { display: none; }
        .frame { position: relative; width: 100%; }
        img { display: block; width: 100%; height: auto; }
        ::slotted(juel-hotspot) { position: absolute; }
    `;

    @property() src = "";
    @property() srcset = "";
    @property() sizes = "";
    /** The picture's words, for people who can't see it. */
    @property() alt = "";
    /** The picture's own size: hotspots are placed in these pixels. */
    @property({ type: Number }) width = 0;
    @property({ type: Number }) height = 0;
    /** `lazy` or `eager` (default: the browser's). */
    @property() loading: "" | "lazy" | "eager" = "";
    /** Every hotspot shows its outline, not only on hover or focus. */
    @property({ type: Boolean, reflect: true }) outlines = false;
    /** Every hotspot shows its number. */
    @property({ type: Boolean, reflect: true }) numbered = false;

    private observer?: MutationObserver;

    /** The hotspots, in order. */
    get hotspots(): Hotspot[] {
        return Array.from(this.children).filter((c): c is Hotspot => c instanceof Hotspot);
    }

    connectedCallback(): void {
        super.connectedCallback();
        this.observer = new MutationObserver(() => this.layout());
        this.observer.observe(this, { childList: true });
    }

    disconnectedCallback(): void {
        super.disconnectedCallback();
        this.observer?.disconnect();
    }

    protected updated(): void {
        this.layout();
    }

    /** Places every hotspot (in percent of the picture), and its label where it fits. Called for you when anything changes. */
    layout(): void {
        const W = this.width || (this.shadowRoot?.querySelector("img") as HTMLImageElement | null)?.naturalWidth || 0;
        const H = this.height || (this.shadowRoot?.querySelector("img") as HTMLImageElement | null)?.naturalHeight || 0;
        this.hotspots.forEach((spot, i) => {
            if (!spot.number) spot.number = i + 1;
            spot.toggleAttribute("outlined", this.outlines);
            spot.toggleAttribute("numbered", this.numbered);
            if (!W || !H) return;
            Object.assign(spot.style, {
                left: `${spot.x / W * 100}%`, top: `${spot.y / H * 100}%`,
                width: `${Math.max(1, spot.w) / W * 100}%`, height: `${Math.max(1, spot.h) / H * 100}%`,
            });
            // A big spot (a whole panel) shows its label inside its top corner, near the pointer; a small one below
            // it, or above it when it's low in the picture. A label runs leftwards from a spot on the right.
            const big = spot.h > H * .3 && spot.w > W * .1;
            spot.setAttribute("label-place", big ? "inside" : spot.y + spot.h / 2 > H * .62 ? "above" : "below");
            spot.setAttribute("label-align", spot.x + spot.w / 2 > W * .6 ? "end" : "start");
        });
    }

    /** Makes one hotspot the active "press here" one (by index or name); none with -1. Returns it. */
    activate(which: number | string): Hotspot | null {
        const spots = this.hotspots;
        const target = typeof which === "number" ? spots[which] ?? null : spots.find(s => s.name === which) ?? null;
        spots.forEach(s => (s.active = s === target));
        return target;
    }

    /** The hotspots as guide steps: a spotlight on each, its label as the title and its content (or its label) as the body. */
    guideSteps(): GuideStepInput[] {
        return this.hotspots.filter(s => !s.hidden).map(s => ({
            target: s,
            title: s.label,
            html: s.innerHTML.trim() || "",
            placement: "auto" as const,
        }));
    }

    /** Guides the reader round the hotspots with juel's guide; ends any tour of this map still showing. */
    tour(options: GuideOptions = {}): VisualGuide {
        ImageMap.current?.end(false);
        const guide = new VisualGuide(this.guideSteps(), { host: this, ...options });
        ImageMap.current = guide;
        guide.start();
        return guide;
    }
    private static current: VisualGuide | null = null;

    render() {
        const ratio = this.width && this.height ? `aspect-ratio: ${this.width} / ${this.height}` : "";
        return html`<div class="frame" part="frame" style=${ratio}>
            <img part="image" src=${this.src} srcset=${this.srcset || nothing} sizes=${this.sizes || nothing} alt=${this.alt}
                width=${this.width || nothing} height=${this.height || nothing} loading=${this.loading || nothing} @load=${() => this.layout()}>
            <slot></slot>
        </div>`;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "juel-image-map": ImageMap;
        "juel-hotspot": Hotspot;
    }
}
