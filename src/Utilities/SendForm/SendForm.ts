import { LitElement } from "lit";
import { customElement, property } from "lit/decorators";
import { DefaultThanks, SendResult, formBody, send, sendAddress } from "./FormSending";

const sendFormStylesId = "juel-send-form-styles";
// A plain, readable form that any theme can restyle: every rule is inside :where(), so it weighs nothing.
const sendFormStyles = `
  :where(form.form) { display: grid; gap: 0.75rem; max-width: 36rem; }
  :where(form.form .form-field) { display: grid; gap: 0.25rem; margin: 0; }
  :where(form.form fieldset.form-field) { border: none; padding: 0; }
  :where(form.form fieldset.form-field label) { display: block; }
  :where(form.form input:not([type=radio]):not([type=checkbox]), form.form textarea) {
    font: inherit; padding: 0.5rem 0.6rem; border: 1px solid #8a8a8a; border-radius: 0.3rem; width: 100%; box-sizing: border-box;
  }
  /* Smaller, never fainter: opacity took the small print below 4.5:1 on some brands' colours (QUESTIONS §95). */
  :where(form.form .form-optional, form.form .form-note, form.form .form-privacy) { font-size: 0.875em; }
  :where(form.form .form-send) { margin: 0; }
  :where(form.form button[type=submit]) { font: inherit; padding: 0.5rem 1.25rem; border-radius: 0.3rem; cursor: pointer; }
  :where(form.form .form-error) { color: #b00020; margin: 0; }
  :where(form.form .form-honey) { display: none; }
  /* Hidden parts stay hidden whatever display a theme (or the rules above) gives them. */
  form.form [hidden] { display: none !important; }
`;

function ensureSendFormStyles() {
    if (document.getElementById(sendFormStylesId)) return;
    const style = document.createElement("style");
    style.id = sendFormStylesId;
    style.textContent = sendFormStyles;
    document.head.append(style);
}

/**
 * Wraps a `<form>` (as Jellyfish writes `::: form`) so it sends without leaving the page: to FormSubmit's AJAX address,
 * or to the form's own `action` for any other service. While sending, the button is disabled; when it has been sent,
 * the fields give way to the form's `.form-thanks` message; when it can't be sent or is refused, it says so plainly and
 * keeps everything that was typed. Without JavaScript, or with no usable `action`, the form posts the ordinary way.
 *
 * Events: `juel-sent` and `juel-send-failed` (detail: the `SendResult`).
 */
@customElement("juel-send-form")
export class JuelSendForm extends LitElement {
    /** Sends somewhere other than the form's own `action` (FormSubmit addresses still use their AJAX twin). */
    @property({ type: String }) action = "";

    /** True while a message is on its way. */
    @property({ type: Boolean, reflect: true }) sending = false;

    protected createRenderRoot(): HTMLElement | DocumentFragment {
        ensureSendFormStyles();
        return this;
    }

    // The form's submit bubbles up to here: listening on the element works even when Juel loads before the form is
    // parsed (a script in <head> connects the element before its children exist).
    connectedCallback() {
        super.connectedCallback();
        this.addEventListener("submit", this.onSubmit);
    }

    disconnectedCallback() {
        this.removeEventListener("submit", this.onSubmit);
        super.disconnectedCallback();
    }

    private onSubmit = (event: Event) => {
        const form = event.target;
        if (!(form instanceof HTMLFormElement) || event.defaultPrevented) return;
        const address = sendAddress(this.action || form.getAttribute("action"));
        if (!address) return; // nowhere to send in place: let the browser post it
        event.preventDefault();
        if (this.sending) return;
        void this.sendNow(form, address);
    };

    private async sendNow(form: HTMLFormElement, address: string) {
        this.sending = true;
        this.showError(form, null);
        const button = form.querySelector<HTMLButtonElement>("button[type=submit], button:not([type])");
        if (button) button.disabled = true;
        let result: SendResult;
        try {
            result = await send(address, formBody(form));
        } finally {
            this.sending = false;
            if (button) button.disabled = false;
        }
        if (result.ok) {
            this.showThanks(form);
            this.dispatchEvent(new CustomEvent("juel-sent", { detail: result, bubbles: true, composed: true }));
        } else {
            // juel's tsconfig isn't strict, so `ok` alone doesn't narrow the union.
            this.showError(form, (result as Extract<SendResult, { ok: false }>).reason);
            this.dispatchEvent(new CustomEvent("juel-send-failed", { detail: result, bubbles: true, composed: true }));
        }
    }

    /** Hides everything in the form but its thank-you message, and shows that (a plain one if it has none). */
    private showThanks(form: HTMLFormElement) {
        let thanks = form.querySelector<HTMLElement>(".form-thanks");
        if (!thanks) {
            thanks = document.createElement("div");
            thanks.className = "form-thanks";
            thanks.setAttribute("role", "status");
            const p = document.createElement("p");
            p.textContent = DefaultThanks;
            thanks.append(p);
            form.append(thanks);
        }
        for (const child of Array.from(form.children)) {
            if (child !== thanks) (child as HTMLElement).hidden = true;
        }
        thanks.hidden = false;
        thanks.setAttribute("tabindex", "-1");
        thanks.focus?.();
    }

    /** Shows `reason` just above the button (or clears it when null); what was typed stays as it was. */
    private showError(form: HTMLFormElement, reason: string | null) {
        let error = form.querySelector<HTMLElement>(".form-error");
        if (reason === null) {
            error?.remove();
            return;
        }
        if (!error) {
            error = document.createElement("p");
            error.className = "form-error";
            error.setAttribute("role", "alert");
            const send = form.querySelector(".form-send");
            if (send) form.insertBefore(error, send);
            else form.append(error);
        }
        error.textContent = reason;
    }
}
