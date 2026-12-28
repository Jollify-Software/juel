/**
 * Calls `then` once `element` can be seen: in the window, and not hidden by a style of its own or round it. Returns what stops the
 * waiting. For things that ask something of another website, so one further down, or on another slide, asks for nothing.
 */
export function whenShown(element: Element, then: () => void): () => void {
    const shown = () => getComputedStyle(element).visibility === "visible";
    let unhidden: MutationObserver | undefined;
    const stop = () => { seen.disconnect(); unhidden?.disconnect(); };
    const seen = new IntersectionObserver(entries => {
        if (!entries[entries.length - 1].isIntersecting) { unhidden?.disconnect(); return; }
        if (shown()) { stop(); then(); return; }
        // In the window, and hidden: a presentation's slides lie one on another, all but one invisible, which this observer
        // doesn't see. What shows a slide is a class or a style on something round the element.
        unhidden ??= new MutationObserver(() => { if (shown()) { stop(); then(); } });
        const watched = { attributes: true, attributeFilter: ["class", "style", "hidden"] };
        const around = (one: Element): Element | null => one.parentElement ?? (one.getRootNode() as ShadowRoot).host ?? null;
        for (let at: Element | null = element; at; at = around(at)) unhidden.observe(at, watched);
    });
    seen.observe(element);
    return stop;
}
