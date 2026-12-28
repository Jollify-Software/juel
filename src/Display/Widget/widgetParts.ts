// What a <juel-widget> is told, read: the address it may show, how tall it is, and the page made round pasted code.

/** A web address that may be shown in a frame: https only, else null (no `javascript:`, no `data:`, nothing beside the page). */
export function readAddress(text: string | null | undefined): URL | null {
    try {
        const url = new URL((text ?? "").trim());
        return url.protocol === "https:" && !!url.hostname ? url : null;
    } catch { return null; }
}

/** The website's name as people say it: `www.example.org` → `example.org`. */
export const siteName = (url: URL) => url.hostname.replace(/^www\./, "");

/** A height in pixels, from 40 to 4000; 480 when it isn't one. */
export function readHeight(value: unknown): number {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.min(4000, Math.max(40, Math.round(n))) : 480;
}

/**
 * What a frame may do. Never `allow-top-navigation`: it can't take the page round it somewhere else. Pasted code never gets
 * `allow-same-origin`: it runs with an origin of its own, so it can't read the page, its cookies or what it keeps. Another website
 * gets it, for its own cookies (a booking page needs them): it's only its own origin. An address on this page's own website is
 * treated as code is.
 */
export const sandboxFor = (address: URL | null, pageOrigin: string) =>
    "allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox" + (address && address.origin !== pageOrigin ? " allow-same-origin" : "");

/** Whether code does anything by itself: it has a script, or something that runs one. */
export const hasScript = (code: string) => /<script\b|\son[a-z]+\s*=|javascript:/i.test(code);

/** What the page made round pasted code says to the page it's in when its scripts may run. */
export const Awake = "juel-widget-awake";

/** Pasted code as a page of its own: links open in a new tab, and a script says first of all that scripts run here. */
export const codePage = (code: string) => "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width\"><base target=\"_blank\">"
    + "<style>body{margin:0;font-family:system-ui,sans-serif}</style>"
    + (hasScript(code) ? `<script>parent.postMessage("${Awake}","*")</script>` : "") + `</head><body>${code}</body></html>`;

/**
 * Whether this page is an editor's preview (`srcdoc`), or one laid out for paper from a `blob:`: those are made again at every
 * change, so a frame in one would ask the other website for its page each time.
 */
export const isPreview = (protocol: string) => protocol === "about:" || protocol === "blob:";
