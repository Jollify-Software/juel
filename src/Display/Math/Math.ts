// <juel-math>: a formula written in TeX (`x^2 + y^2 = z^2`, `\frac{a}{b}`, `\int_0^1 f(x)\,dx`), drawn as MathML by
// Temml (MIT, bundled: no files fetched at run time). The shared Markdown writes it for `$…$`, `$$…$$` and
// ```` ```math ```` (jollify-markdown DIALECT.md "Maths and music").
//
// It draws into its own light DOM, once, when it's first connected, so what's on the page is finished MathML: a
// report's pages (Paged.js) measure and copy it like any text, and a copy of a drawn one isn't drawn again. The TeX
// stays on the element as `tex`, so changing `tex` (or `display`) draws it again.
// Its CommonJS build by path: Parcel takes the package's `main`, a browser script that exports nothing.
import * as TemmlModule from "temml/dist/temml.cjs";
import { MathStyles } from "./MathStyles";

type Temml = { render(tex: string, node: Element, options: Record<string, unknown>): void };
/** Temml, whichever way the bundler hands it over (its CommonJS build, or its ES module's default). */
const temml: Temml = (TemmlModule as unknown as Temml).render ? TemmlModule as unknown as Temml
    : (TemmlModule as unknown as { default: Temml }).default;

const StyleId = "juel-math-styles";

/** Temml's look for <math>, once a document (MathML needs no fonts of ours: the system's math font draws it). */
function addStyles(doc: Document) {
    if (doc.getElementById(StyleId)) return;
    const style = doc.createElement("style");
    style.id = StyleId;
    style.textContent = MathStyles;
    doc.head?.prepend(style);
}

export class JuelMath extends HTMLElement {
    static get observedAttributes() { return ["tex", "display"]; }

    private drawing = false;
    /** Set once it has its source: an attribute set before then (the parser's, at upgrade) draws nothing. */
    private started = false;

    /** The formula, in TeX. Taken from the element's text the first time. */
    get tex(): string { return this.getAttribute("tex") ?? ""; }
    set tex(value: string) { this.setAttribute("tex", value); }

    /** A formula on a line of its own, centred (`$$…$$`), not inside a sentence (`$…$`). */
    get display(): boolean { return this.hasAttribute("display"); }
    set display(value: boolean) { this.toggleAttribute("display", value); }

    connectedCallback() {
        addStyles(this.ownerDocument);
        // A copy of a drawn one (a report's pages, a slide's clone) already holds its drawing.
        if (this.hasAttribute("data-drawn")) { this.started = true; return; }
        // Parsed with the script already loaded, it's connected at its start tag, before its text is read.
        if (!this.hasAttribute("tex") && this.ownerDocument.readyState == "loading") {
            this.ownerDocument.addEventListener("DOMContentLoaded", () => this.start(), { once: true });
            return;
        }
        this.start();
    }

    /** Draw it, taking the source from the element's text when there's no `tex` yet. */
    start() {
        if (!this.isConnected || this.started) return;
        this.started = true;
        if (!this.hasAttribute("tex")) this.setAttribute("tex", (this.textContent ?? "").trim());
        else this.draw();
    }

    attributeChangedCallback(_name: string, old: string | null, value: string | null) {
        if (this.started && old !== value && this.isConnected) this.draw();
    }

    /** Draw `tex` as MathML. A mistake in the TeX shows the TeX in red with what's wrong, never a blank. */
    draw() {
        if (this.drawing) return;
        this.drawing = true;
        try {
            this.replaceChildren();
            try {
                temml.render(this.tex, this, { displayMode: this.display, annotate: true, throwOnError: false });
                this.removeAttribute("title");
            } catch (e) {
                this.textContent = this.tex;
                this.setAttribute("title", String((e as Error)?.message ?? e));
                this.classList.add("juel-math--error");
            }
            this.setAttribute("data-drawn", "");
        } finally {
            this.drawing = false;
        }
    }
}

if (!customElements.get("juel-math")) customElements.define("juel-math", JuelMath);

declare global {
    interface HTMLElementTagNameMap { "juel-math": JuelMath }
}
