import { CSSResultGroup, html, nothing, unsafeCSS } from "lit";
import { customElement, property, query, state } from "lit/decorators.js";
import { JuelAsyncComponent } from "../../_Base/JuelAsyncComponent";
import Styles from "bundle-text:./Map.less";
import { canBeLive, MapPlace, placeText, readPlace, readTiles } from "./mapPlace";
import type { IMapProvider } from "./Providers/IMapProvider";
import { LeafletProvider } from "./Providers/LeafletProvider";

/** The map drawers by name (`provider="leaflet"`): another is added here. A name that isn't here gets Leaflet. */
export const MapProviders: Record<string, () => IMapProvider> = { leaflet: () => new LeafletProvider() };

/**
 * `<juel-map at="51.4779,-0.0015" zoom="16" label="Village hall"><img src="hall-map.png" alt="…"></juel-map>`: a map with a pin.
 *
 * What's inside is a picture of the map, shown wherever a live one can't be: with no connection, on paper, on a page opened
 * from a file, in a sandboxed preview, and where Juel isn't loaded at all. Everywhere else the live map takes its place, at its
 * size, when it scrolls into view. See README.md.
 */
@customElement("juel-map")
export class JuelMap extends JuelAsyncComponent {

    static styles?: CSSResultGroup = unsafeCSS(Styles);

    /** Who draws it: a name in `MapProviders`. */
    @property() provider = "leaflet";
    /** The pin's place, and the middle of the map: "latitude,longitude". */
    @property() at: string | null = null;
    /** The middle of the map, with no pin (or away from it). */
    @property() center: string | null = null;
    @property({ type: Number }) zoom = 13;
    /** What the place is called: the pin's words, and the map's name for a screen reader. */
    @property() label = "";
    /** `auto`; `press`: the picture until somebody presses Show the live map, so nothing is asked of the map service before then; `off`: only ever the picture. */
    @property() live: "auto" | "press" | "off" = "auto";
    /** Another service's pictures of the map: its https address with {z}, {x} and {y}, and the credit it asks for. */
    @property() tiles: string | null = null;
    @property() credit: string | null = null;
    /** The pin can be dragged or put down with a press (`pin-moved`), for an editor. */
    @property({ type: Boolean }) movable = false;

    @state() private pressed = false;
    @state() private failed = false;
    @query(".map") private into?: HTMLElement;
    private drawer?: IMapProvider;
    private putDown?: string;
    private seen?: IntersectionObserver;
    private unhidden?: MutationObserver;
    private sized?: ResizeObserver;

    connectedCallback(): void {
        super.connectedCallback();
        this.toggleAttribute("pictured", !!this.querySelector("img"));
        if (this.hasUpdated) this.watch();
    }

    disconnectedCallback(): void {
        super.disconnectedCallback();
        this.stop();
    }

    protected firstUpdated(changed?: any): void {
        super.firstUpdated(changed);
        this.watch();
    }

    protected updated(changed: Map<string, unknown>): void {
        if (changed.has("pressed") && this.pressed) this.watch();
        if (!this.drawer) return;
        if (["provider", "tiles", "credit", "label", "movable", "live"].some(name => changed.has(name))) { this.stop(); this.watch(); return; }
        if (changed.has("at") || changed.has("center") || changed.has("zoom")) {
            const pin = readPlace(this.at), centre = readPlace(this.center) ?? pin;
            if (pin) this.drawer.setPin(pin);
            const now = this.drawer.view();
            // A pin somebody has just put down stays where they put it, and the map stays as they've moved and zoomed it.
            const zoom = changed.has("zoom") ? this.zoom : now.zoom, moved = changed.has("center") || changed.has("at") && this.at !== this.putDown;
            if (centre && (moved && placeText(centre) !== placeText(now.centre) || zoom !== now.zoom)) this.drawer.setView(moved ? centre : now.centre, zoom);
        }
    }

    /** The provider's own map, once it's showing (`isReady`). */
    getMap() { return this.drawer?.getMap(); }

    /** What the map shows now: its middle and its zoom; null when it isn't live. */
    get view(): { centre: MapPlace; zoom: number } | null { return this.drawer?.view() ?? null; }

    /** The map as it's showing, with its pin and credit, as a picture (PNG). */
    picture(): Promise<Blob> {
        return this.drawer ? this.drawer.picture() : Promise.reject(new Error("The map isn't showing"));
    }

    /** Whether a live map can be here at all: this page can say who it is, there's a place, and it isn't a page laid out for paper. */
    private get possible(): boolean {
        return this.live !== "off" && !this.failed && !!(readPlace(this.center) ?? readPlace(this.at) ?? this.querySelector(":scope > :not(p, img, figure, a)"))
            && canBeLive(location.protocol.startsWith("http") ? { protocol: location.protocol, hostname: location.hostname, origin: window.origin } : { protocol: location.protocol, hostname: "", origin: "null" })
            && !this.closest("logbook-report, .pagedjs_page");
    }

    /** Live once it's on the screen: a map further down, or on another slide, asks for nothing. */
    private watch() {
        this.seen?.disconnect();
        this.unhidden?.disconnect();
        if (this.drawer || !this.possible || (this.live === "press" && !this.pressed)) return;
        this.seen = new IntersectionObserver(entries => {
            if (!entries[entries.length - 1].isIntersecting) { this.unhidden?.disconnect(); return; }
            if (this.shown()) { this.start(); return; }
            // In the window, and hidden: a presentation's slides lie one on another, all but one invisible, which this observer
            // doesn't see. What shows a slide is a class or a style on something round the map.
            this.unhidden ??= new MutationObserver(() => { if (this.shown()) this.start(); });
            const watched = { attributes: true, attributeFilter: ["class", "style", "hidden"] };
            const around = (one: Element): Element | null => one.parentElement ?? (one.getRootNode() as ShadowRoot).host ?? null;
            this.unhidden.observe(this, watched);
            for (let at = around(this); at; at = around(at)) this.unhidden.observe(at, watched);
        });
        this.seen.observe(this);
    }

    private shown() { return getComputedStyle(this).visibility === "visible"; }

    /** The live map lies over the picture itself, which a page may keep narrower or lower than the line it's on. */
    private cover() {
        const picture = this.querySelector("img"), box = picture?.getBoundingClientRect(), own = this.getBoundingClientRect();
        if (!this.into || !box?.width || !box.height || !own.width || !own.height) return;
        // In the element's own pixels: a presentation is drawn at another scale.
        const x = this.offsetWidth / own.width, y = this.offsetHeight / own.height;
        Object.assign(this.into.style, { inset: "auto", left: `${(box.left - own.left) * x}px`, top: `${(box.top - own.top) * y}px`, width: `${box.width * x}px`, height: `${box.height * y}px` });
    }

    private start() {
        if (this.drawer || !this.into || !this.isConnected) return;
        this.seen?.disconnect();
        this.unhidden?.disconnect();
        const pin = readPlace(this.at), centre = readPlace(this.center) ?? pin ?? { lat: 51.505, lng: -0.09 };
        this.into.hidden = false;
        this.cover();
        const drawer = this.drawer = (MapProviders[this.provider] ?? MapProviders.leaflet)();
        drawer.init({
            into: this.into, centre, zoom: this.zoom, tiles: readTiles(this.tiles, this.credit), pin: !!pin, label: this.label, movable: this.movable,
            onPin: place => { this.at = this.putDown = placeText(place); this.dispatchEvent(new CustomEvent("pin-moved", { detail: place, bubbles: true, composed: true })); },
            onShown: () => this.toggleAttribute("showing", true),
            onFailed: () => { this.failed = true; this.stop(); },
        });
        if (pin && placeText(pin) !== placeText(centre)) drawer.setPin(pin);
        this.sized = new ResizeObserver(() => { this.cover(); drawer.resized(); });
        for (const part of [this, this.into, this.querySelector("img")]) if (part) this.sized.observe(part);
        this.resolveReady(1);
    }

    private stop() {
        this.seen?.disconnect();
        this.unhidden?.disconnect();
        this.sized?.disconnect();
        this.drawer?.remove();
        this.drawer = undefined;
        this.toggleAttribute("showing", false);
        if (this.into) { this.into.replaceChildren(); this.into.hidden = true; this.into.removeAttribute("style"); }
    }

    // A press or a key that works the map isn't also the page's (a presentation's next slide).
    private hold = (e: Event) => {
        if (e instanceof KeyboardEvent && !/^(Arrow|[+=\-_]$|Enter$| $)/.test(e.key)) return;
        e.stopPropagation();
    };

    render() {
        const pictured = this.hasAttribute("pictured");
        return html`<div class="picture"><slot></slot></div>
            <div class="map" hidden role="region" aria-label=${this.label ? `Map: ${this.label}` : "Map"} @click=${this.hold} @dblclick=${this.hold} @keydown=${this.hold} @pointerdown=${this.hold} @touchstart=${this.hold}></div>
            ${this.live === "press" && !this.pressed && this.possible ? html`<button class="show" type="button" @click=${(e: Event) => { e.stopPropagation(); this.pressed = true; }}>Show the live map</button>` : nothing}
            ${!pictured && !this.possible && this.hasUpdated ? html`<div class="none">${this.failed ? "The map couldn't be reached." : "The map shows on the published page."}</div>` : nothing}`;
    }
}
