import { CSSResultGroup, html, nothing, unsafeCSS } from "lit";
import { customElement, property, query, state } from "lit/decorators.js";
import { JuelComponent } from "../../_Base/JuelComponent";
import { whenShown } from "../../_Utils/whenShown";
import Styles from "bundle-text:./Widget.less";
import { Awake, codePage, hasScript, isPreview, readAddress, readHeight, sandboxFor, siteName } from "./widgetParts";

/**
 * `<juel-widget src="https://…" label="Book a visit" height="480"><a href="https://…">Open Book a visit</a></juel-widget>`: another
 * website's page in this one; or, with no `src`, the HTML written in a `<pre>` inside it.
 *
 * It's shut in a sandboxed frame, and loads when it's first seen. On paper, in a report and in an editor's preview it's a card with
 * its name and what's inside it (a link). See README.md.
 */
@customElement("juel-widget")
export class JuelWidget extends JuelComponent {

    static styles?: CSSResultGroup = unsafeCSS(Styles);

    /** The page's address: https. */
    @property() src: string | null = null;
    /** What it is, in a few words: the card's words, and the frame's name to a screen reader. */
    @property() label = "";
    /** In pixels: 480 when it isn't given. */
    @property() height: string | number | null = null;
    /** `auto`; `now`: in a preview too, and without waiting to be seen; `off`: only ever the card. */
    @property() live: "auto" | "now" | "off" = "auto";

    @state() private started = false;
    /** Its scripts were stopped by the page it's in (a Content-Security-Policy). */
    @state() private stopped = false;
    @query("iframe") private frame?: HTMLIFrameElement;
    private stopWaiting?: () => void;
    private inside?: MutationObserver;
    /** The code as it was last shown. */
    private lastCode = "";
    private awake = false;

    connectedCallback(): void {
        super.connectedCallback();
        window.addEventListener("message", this.onMessage);
        // The code can arrive after the element (its script in the page's head runs first), or be changed.
        this.lastCode = this.code;
        this.inside = new MutationObserver(() => {
            if (this.code === this.lastCode) return;
            this.lastCode = this.code;
            this.stopped = this.awake = false;
            this.requestUpdate();
            if (!this.started) this.wait();
        });
        this.inside.observe(this, { childList: true, characterData: true, subtree: true });
        if (this.hasUpdated) this.wait();
    }

    disconnectedCallback(): void {
        super.disconnectedCallback();
        window.removeEventListener("message", this.onMessage);
        this.stopWaiting?.();
        this.inside?.disconnect();
        // A frame moved in the page starts again anyway.
        this.started = false;
    }

    protected firstUpdated(changed?: any): void {
        super.firstUpdated(changed);
        this.wait();
    }

    protected willUpdate(changed: Map<string, unknown>): void {
        super.willUpdate(changed);
        if (changed.has("src")) { this.stopped = false; this.awake = false; }
    }

    protected updated(changed: Map<string, unknown>): void {
        super.updated(changed);
        if ((changed.has("live") || changed.has("src")) && !this.started) this.wait();
    }

    /** The HTML pasted into it: what's in its `<pre>`, as text. */
    get code(): string { return this.src ? "" : this.querySelector("pre")?.textContent?.trim() ?? ""; }

    /** Whether it can be live here at all. */
    private get possible(): boolean {
        return this.live !== "off" && (this.live === "now" || !isPreview(location.protocol)) && !!(this.src ? readAddress(this.src) : this.code)
            && !this.closest("logbook-report, .pagedjs_page");
    }

    private wait() {
        this.stopWaiting?.();
        this.stopWaiting = undefined;
        if (!this.possible) { this.started = false; return; }
        if (this.live === "now") this.started = true;
        else this.stopWaiting = whenShown(this, () => { this.started = true; });
    }

    private onMessage = (e: MessageEvent) => {
        if (e.data === Awake && this.frame && e.source === this.frame.contentWindow) this.awake = true;
    };

    // Its own first script speaks before the frame has loaded: silence means the page round it lets no such script run.
    private onLoad = () => {
        const frame = this.frame;
        if (this.src || !hasScript(this.code)) return;
        setTimeout(() => { if (this.isConnected && frame === this.frame && !this.awake) this.stopped = true; }, 500);
    };

    render() {
        const address = readAddress(this.src), code = this.code, live = this.started && this.possible && !this.stopped, name = this.label || (address ? siteName(address) : "Something from the web");
        const why = this.stopped ? "It needs its own code to run, which this page doesn't allow. It works on the published page."
            : this.src && !address ? "Its address has to start with https://"
            : !this.src && !code ? "Nothing to show yet."
            : isPreview(location.protocol) && this.live !== "off" ? "It shows when this is presented or published." : "";
        // What's inside is the card's link; pasted code isn't for reading.
        return html`<style>:host { height: ${readHeight(this.height)}px; }</style>
            <div class="card">
                <div class="name">${name}</div>
                ${address && this.label ? html`<div class="site">${siteName(address)}</div>` : nothing}
                ${why ? html`<div class="why">${why}</div>` : nothing}
                ${code ? nothing : html`<slot></slot>`}
            </div>
            ${live ? html`<iframe title=${name} sandbox=${sandboxFor(address, window.origin)} allow="fullscreen; clipboard-write; encrypted-media; picture-in-picture"
                referrerpolicy="strict-origin-when-cross-origin" src=${address?.href ?? nothing} srcdoc=${address ? nothing : codePage(code)} @load=${this.onLoad}></iframe>` : nothing}`;
    }
}
