// <juel-music>: music written in ABC notation (a folk-tune text format: `X:1`, `K:G`, `|GABc d2|`), drawn as a
// stave in SVG by abcjs (MIT, bundled: only its drawing part, not its player or editor). The shared Markdown writes
// it for ```` ```music ```` and ```` ```abc ```` (jollify-markdown DIALECT.md "Maths and music").
//
// Like <juel-math> it draws into its own light DOM, once, so a report's pages (Paged.js) measure and copy the
// finished SVG, and a copy isn't drawn again. abcjs measures text to lay a stave out, which gives nonsense inside
// something hidden (a slide not on show, a page not laid out yet), so it draws on an off-screen stage in the
// document and the SVG is moved in. The SVG scales to the width it's given (abcjs's `responsive: "resize"`).
//
// `layout-width` sets the width the stave is laid out at (740px by default). A short tune shown somewhere small (a
// card, a small preview) sets it near the width it's shown at, so the stave fills the space instead of being a
// full-width line scaled down to a sliver.
import renderAbc from "abcjs/src/api/abc_tunebook_svg";

const StyleId = "juel-music-styles";
/** The width a stave is laid out at, in px, unless `layout-width` says otherwise. The drawing then scales to fit. */
const StageWidth = 740;
/** The narrowest `layout-width` taken: below this abcjs crams a bar's notes on top of each other. */
const MinLayoutWidth = 120;

const Styles = `
juel-music { display: block; margin: 0.6em 0; color: inherit; }
/* abcjs's "resize" lays the SVG absolutely in a padded box (the stage, left behind): here it's in the flow and keeps its own proportions (its viewBox). */
juel-music svg { display: block; position: static !important; width: 100% !important; max-width: 100%; height: auto !important; }
juel-music.juel-music--error { color: #b00020; font-family: ui-monospace, Consolas, monospace; white-space: pre-wrap; }
`;

function addStyles(doc: Document) {
    if (doc.getElementById(StyleId)) return;
    const style = doc.createElement("style");
    style.id = StyleId;
    style.textContent = Styles;
    doc.head?.prepend(style);
}

/** The text of a block as written, its common indent taken off (a block indented in HTML by hand). */
function dedent(text: string): string {
    const lines = text.replace(/\r\n?/g, "\n").split("\n");
    while (lines.length && !lines[0].trim()) lines.shift();
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    const indent = Math.min(...lines.filter(l => l.trim()).map(l => /^[ \t]*/.exec(l)![0].length));
    return lines.map(l => l.slice(Number.isFinite(indent) ? indent : 0)).join("\n");
}

export class JuelMusic extends HTMLElement {
    static get observedAttributes() { return ["abc", "layout-width"]; }

    private drawing = false;
    /** Set once it has its source: an attribute set before then (the parser's, at upgrade) draws nothing. */
    private started = false;

    /** The music, in ABC notation. Taken from the element's text the first time. */
    get abc(): string { return this.getAttribute("abc") ?? ""; }
    set abc(value: string) { this.setAttribute("abc", value); }

    /** The width, in px, the stave is laid out at (the `layout-width` attribute): 740 when it isn't set or isn't a
     *  number, never less than 120. Set it near the width the music is shown at when that's much narrower. */
    get layoutWidth(): number {
        const value = parseFloat(this.getAttribute("layout-width") ?? "");
        return Number.isFinite(value) && value > 0 ? Math.max(MinLayoutWidth, Math.round(value)) : StageWidth;
    }
    set layoutWidth(value: number) { this.setAttribute("layout-width", String(value)); }

    /** What abcjs warned about the last drawing (a bar too long, a note it didn't understand). */
    warnings: string[] = [];

    connectedCallback() {
        addStyles(this.ownerDocument);
        // A copy of a drawn one (a report's pages, a slide's clone) already holds its drawing.
        if (this.hasAttribute("data-drawn")) { this.started = true; return; }
        // Parsed with the script already loaded, it's connected at its start tag, before its text is read.
        if (!this.hasAttribute("abc") && this.ownerDocument.readyState == "loading") {
            this.ownerDocument.addEventListener("DOMContentLoaded", () => this.start(), { once: true });
            return;
        }
        this.start();
    }

    /** Draw it, taking the source from the element's text when there's no `abc` yet. */
    start() {
        if (!this.isConnected || this.started) return;
        this.started = true;
        if (!this.hasAttribute("abc")) this.setAttribute("abc", dedent(this.textContent ?? ""));
        else this.draw();
    }

    attributeChangedCallback(_name: string, old: string | null, value: string | null) {
        if (this.started && old !== value && this.isConnected) this.draw();
    }

    /** Draw `abc` as a stave. Nothing it can read shows the notation as text, in red, never a blank. */
    draw() {
        if (this.drawing) return;
        this.drawing = true;
        const doc = this.ownerDocument;
        const width = this.layoutWidth;
        const stage = doc.createElement("div");
        stage.style.cssText = `position:absolute; left:-20000px; top:0; width:${width}px; visibility:hidden; pointer-events:none`;
        stage.setAttribute("aria-hidden", "true");
        try {
            (doc.body ?? doc.documentElement).append(stage);
            const tunes = renderAbc(stage, this.abc, { responsive: "resize", add_classes: true, staffwidth: width - 20 }) ?? [];
            this.warnings = tunes.flatMap((t: { warnings?: string[] }) => t.warnings ?? []).map(w => w.replace(/<[^>]+>/g, ""));
            this.replaceChildren(...Array.from(stage.childNodes));
            const drew = !!this.querySelector("svg");
            this.classList.toggle("juel-music--error", !drew && !!this.abc.trim());
            if (!drew) this.textContent = this.abc;
            if (this.warnings.length) this.setAttribute("title", this.warnings.join("\n"));
            else this.removeAttribute("title");
            this.setAttribute("data-drawn", "");
        } catch (e) {
            this.textContent = this.abc;
            this.classList.add("juel-music--error");
            this.setAttribute("title", String((e as Error)?.message ?? e));
            this.setAttribute("data-drawn", "");
        } finally {
            stage.remove();
            this.drawing = false;
        }
    }
}

if (!customElements.get("juel-music")) customElements.define("juel-music", JuelMusic);

declare global {
    interface HTMLElementTagNameMap { "juel-music": JuelMusic }
}
