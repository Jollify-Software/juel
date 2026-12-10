// The pure half of <juel-send-form>: where a form sends in place, what it sends, and what the reply means.
// Kept apart from the element so Jest can test it without a browser.

/** What one attempt to send came to. */
export type SendResult =
    | { ok: true }
    /** `refused`: the service answered and said no (its reason is in `reason`); otherwise it couldn't be reached or failed. */
    | { ok: false; refused: boolean; reason: string };

/** Said when the service can't be reached at all (offline, blocked). */
export const OfflineReason = "It couldn't be sent: check your connection and try again.";

/** Said when the service fails without a reason of its own. */
export const FailedReason = "It couldn't be sent just now. Please try again in a moment.";

/** Said when the service refuses without saying why. */
export const RefusedReason = "It wasn't accepted.";

/** Shown when a form has no thank-you message of its own. */
export const DefaultThanks = "Thank you: your message has been sent.";

/**
 * The address to send to in place. A FormSubmit address (`https://formsubmit.co/<to>`) becomes its AJAX twin
 * (`https://formsubmit.co/ajax/<to>`), which answers in JSON and works across sites; any other address is used as it is.
 * Null when there's no usable address (the form is then left to post the ordinary way).
 */
export function sendAddress(action: string | null | undefined): string | null {
    if (!action) return null;
    let url: URL;
    try {
        url = new URL(action);
    } catch {
        return null;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.hostname === "formsubmit.co" || url.hostname === "www.formsubmit.co") {
        if (!url.pathname.startsWith("/ajax/") && url.pathname.length > 1) url.pathname = "/ajax" + url.pathname;
    }
    return url.toString();
}

/**
 * What the form sends: its fields as the browser would post them (files included), plus `_replyto` set to the email
 * field named by the form's `data-replyto`, so the owner can just press Reply.
 */
export function formBody(form: HTMLFormElement): FormData {
    const body = new FormData(form);
    const replyField = form.dataset.replyto;
    if (replyField && !body.has("_replyto")) {
        const value = body.get(replyField);
        if (typeof value === "string" && value.trim()) body.set("_replyto", value.trim());
    }
    return body;
}

/** FormSubmit's "no" inside a 2xx reply: `success` false or `"false"`; its `message` is the reason. Null otherwise. */
export function refusalIn(reply: unknown): string | null {
    if (!reply || typeof reply !== "object") return null;
    const { success, message } = reply as { success?: unknown; message?: unknown };
    if (success !== false && success !== "false") return null;
    return typeof message === "string" && message.trim() ? message.trim() : RefusedReason;
}

type Fetch = (url: string, init?: RequestInit) => Promise<Pick<Response, "ok" | "status" | "json">>;

/** Sends `body` to `address` and says how it went. Never throws. */
export async function send(address: string, body: FormData, fetchFn: Fetch = (u, i) => fetch(u, i)): Promise<SendResult> {
    let response: Awaited<ReturnType<Fetch>>;
    try {
        response = await fetchFn(address, { method: "POST", body, headers: { Accept: "application/json" } });
    } catch {
        return { ok: false, refused: false, reason: OfflineReason };
    }
    let reply: unknown = null;
    try {
        reply = await response.json();
    } catch {
        reply = null;
    }
    if (!response.ok) {
        const reason = reply && typeof reply === "object" && typeof (reply as { message?: unknown }).message === "string"
            ? ((reply as { message: string }).message.trim() || FailedReason)
            : FailedReason;
        // 4xx is the service saying no to this message; 5xx is the service failing.
        return { ok: false, refused: response.status >= 400 && response.status < 500, reason };
    }
    const refusal = refusalIn(reply);
    return refusal ? { ok: false, refused: true, reason: refusal } : { ok: true };
}
