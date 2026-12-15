// The rebuilt guide's step shape and its "seen" memory (DOCS-PLAN H3).
// Used by VisualGuide (Guide.ts), juel.guide and <juel-guide>.
import { GuideTarget } from "./GuideTarget";
import { Step } from "./Step";

/** Where a step's card sits beside its target. */
export type GuidePlacement = "auto" | "above" | "below" | "left" | "right";

/** One step of a guide. */
export interface GuideStep {
    /** What to point at: a selector (` >>> ` crosses into a shadow root), an element, or a function. */
    target: GuideTarget;
    title: string;
    /** The step's body, as HTML. */
    html: string;
    placement: GuidePlacement;
    /** How long (ms) to wait for a missing target before skipping the step; 0 skips at once. */
    wait: number;
    /**
     * Optional: acts the step out. The card then has a "Show me" button (or
     * `actLabel`); pressing it hides the guide, runs `act`, waits for its
     * promise, and shows the step again.
     */
    act?: () => unknown;
    /** The act button's words (default "Show me"). */
    actLabel?: string;
}

/** A step as a caller may give it: the new fields, or today's `{ selector, title, description }`. */
export type GuideStepInput = Partial<GuideStep> & Partial<Step>;

const Placements: GuidePlacement[] = ["auto", "above", "below", "left", "right"];

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/**
 * Fills in a step's defaults. Today's steps keep working: `selector` is the
 * target and `description` is plain text (escaped into the HTML body).
 */
export function toGuideStep(input: GuideStepInput): GuideStep {
    const placement = Placements.includes(input.placement as GuidePlacement) ? input.placement as GuidePlacement : "auto";
    const step: GuideStep = {
        target: input.target ?? input.selector ?? "",
        title: input.title ?? "",
        html: input.html ?? (input.description ? escapeHtml(input.description) : ""),
        placement,
        wait: Math.max(0, Number(input.wait) || 0),
    };
    // Only a function acts; the label goes with it.
    if (typeof input.act === "function") {
        step.act = input.act;
        step.actLabel = input.actLabel?.trim() || "Show me";
    }
    return step;
}

const SeenPrefix = "juel-guide-seen:";

/** Whether the guide stored under `key` has been seen (finished or skipped) on this browser. */
export function isSeen(key: string): boolean {
    try {
        return !!key && localStorage.getItem(SeenPrefix + key) === "1";
    } catch {
        return false;
    }
}

/** Remembers that the guide stored under `key` has been seen. */
export function markSeen(key: string): void {
    try {
        if (key) localStorage.setItem(SeenPrefix + key, "1");
    } catch { /* storage may be off: the guide is then offered again */ }
}

/** Forgets that the guide stored under `key` was seen, so a page offers it again. */
export function resetSeen(key: string): void {
    try {
        if (key) localStorage.removeItem(SeenPrefix + key);
    } catch { /* nothing stored */ }
}
