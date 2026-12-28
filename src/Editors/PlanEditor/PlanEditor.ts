import { LitElement, css, html, svg as svgTemplate, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators';
import { unsafeSVG } from 'lit/directives/unsafe-svg';
import { HistoryController } from '../../_Base/HistoryController';
import {
    attributesOf, bulgesOf, bulgeTo, centreTurn, containerFor, cornersOf, curvedPoints, dropBulge, ensureIds, formatPoints, isLevelGroup, levelOf,
    mirrorItem, nearestEdge, nearestPoint, ovalOf, parsePlan, parsePoints, planBounds, planItems, rectFrom, rectTurn, renameCopies, reshapeRect, serializePlan,
    setAttributesOf, setBulges, sideMiddle, sidePoints, snapAngle, snapTo, splitBulge, SvgNs, translateItem, turnItem, turnOf, turnPoint, wholeTurn, type MirrorAxis, type Point, type TurnBy,
} from './planDocument';

/** A rectangle in plan units. */
interface Box { x: number; y: number; width: number; height: number }

/** What a click or drag does: pick and move, or draw a shape of that kind. */
export type PlanTool = 'select' | 'rect' | 'polygon' | 'polyline' | 'circle' | 'oval' | 'point' | 'underlay' | 'measure';

/** A picture under the plan to trace over (`underlay`): its address, where it lies in plan units, and how strongly it shows (0 to 1, 1 by default). */
export interface PlanUnderlay { href: string; x: number; y: number; width: number; height: number; opacity?: number }

/**
 * A placeholder the app shows on the plan for a shape that isn't in it yet (an app's
 * auto-placed platform): a dashed circle in plan units on storey `level` (default 0), with an
 * optional `label`. Pressing one (the select tool) draws it for real, a `<circle>` with its
 * `attributes`, and drags it on: one history entry, `plan-changed` `{ reason: 'draw' }`, then
 * `ghost-drawn` `{ ghost, id }`. Ghosts are the app's: not part of `svg`, not in the history.
 */
export interface PlanGhost { id: string; cx: number; cy: number; r: number; level?: number; label?: string; attributes?: Record<string, string> }

/** Why the plan changed (`plan-changed`'s `reason`). */
export type PlanChangeReason = 'move' | 'delete' | 'attributes' | 'draw' | 'reshape' | 'turn' | 'copy' | 'mirror' | 'undo' | 'redo';

/** What Copy took: the shapes' own markup, for every plan editor on the page, and where they were last put (each paste there steps on). */
let clipboard: { shapes: string[]; editor: unknown; level: number; steps: number } | null = null;

/** How close (screen px) a point must be to a corner to snap to it, or to a handle or edge to pick it. */
const SnapPx = 8;
const HandlePx = 9;
/** A line drawn thinner than `ThinLinePx` on screen (a wall, on a plan of a whole site) is shown that wide, and is picked from this near (a finger, twice it), in screen px. */
const ThinLinePx = 1.5, LineGrabPx = 5;
/** A side shorter than this on screen (px) has no handle to curve it by, unless it's curved already: its corners need the room. */
const CurveSidePx = 48;
/** How near straight (screen px) a side being curved settles on straight. */
const CurveSettlePx = 5;
/** The turn handle: how far outside the selection it stands, and how close a press must be (a finger's too), in screen px. */
const TurnGapPx = 26, TurnGrabPx = 14;
/** How near a quarter turn (degrees) a turn settles on it. */
const TurnSettle = 3;

/**
 * `<juel-plan-editor>`: edits an SVG plan, a floor plan most often (the Jollify
 * app's virtual layouts; Parterre's annotated SVG). Any SVG works: the editor
 * draws, moves and reshapes shapes and sets attributes; what a `data-*`
 * attribute *means* is the app's business.
 *
 * - **Document:** `svg`, the plan's text (in and out). Its items are the root's
 *   shapes and groups and those in storey groups (`<g data-fixture="level"
 *   data-level="n">`); each gets an `id` if it has none.
 * - **View:** a grid (`grid`, in plan units; every tenth line darker), zoom (wheel,
 *   `+`/`-`, `fit()` or `0`, two fingers pinching) and pan (drag with the middle button, with Space held,
 *   or with two fingers). A second finger undoes what the first began: two fingers change nothing.
 * - **Storeys:** `level` shows one storey; the others are faint and can't be picked
 *   (tracing paper). An item's storey is its own `data-level`, its group's, or 0.
 *   New shapes go in the storey's group (made when there's none).
 * - **Tools** (`tool`): `select`; `rect` and `circle` (drag a corner to the opposite
 *   one, or the centre out; a click makes one two grid steps across); `oval` (corner to corner, Shift for a round one: a
 *   `<polygon>` of eight points with curved sides where `curvesBy` says to keep them, else of many short ones); `polygon`
 *   (click the corners; click the first again, double-click or Enter to close) and
 *   `polyline` (double-click or Enter to finish), Backspace taking the last point
 *   back and Escape dropping the shape; `point` (a small circle, for a model or a
 *   label). New shapes get `newAttributes` (the app's `data-fixture`, fill…; `{id}` in a
 *   value is the new shape's id), are
 *   selected, and fire `shape-created` `{ id, kind }`.
 * - **Snapping:** to other shapes' corners nearby, else to the grid unless `snap`
 *   is off; Alt turns both off, and Shift keeps a line to 45° steps.
 * - **Selection** (the `select` tool): click (Shift adds or removes), a box on empty
 *   space, Ctrl+A, Escape. Drag the selection to move it; the arrow keys nudge it (Shift:
 *   ten steps); Delete removes it. One selected shape shows handles: a rect's corners
 *   resize it, a polygon's, polyline's or line's points move (double-click an edge to add
 *   one, Alt+click a point to remove it), a circle's handle sets its radius. A shape so small on screen that its
 *   handles cover it still moves by its middle.
 * - **Turning:** the round handle outside the selection turns it about its middle, in whole degrees that settle on a
 *   quarter turn nearby; Shift keeps 15° steps, Alt turns the settling off. Several shapes turn together, as one. A rect
 *   gets `transform="rotate(a cx cy)"` about its middle and keeps its own width and height; a polygon's, polyline's and
 *   line's points move. `turnsBy(attributes, kind)` says otherwise for a shape: the name of an attribute that holds its
 *   angle (a model's `data-rotate`), or `false` for one that doesn't turn (a circle, unless told).
 * - **Curved sides:** where `curvesBy(attributes, kind)` names an attribute, a polygon or polyline has a round handle in the
 *   middle of each side too: drag it out to curve the side (at most a half circle; it settles on straight nearby, Alt turns
 *   that off), Alt+click it for a straight side. The attribute holds one number a side (see `bulgesOf`).
 * - **Copies:** `copy()` (Ctrl+C), `cut()` (Ctrl+X) and `paste()` (Ctrl+V, `canPaste`) on this storey, another, or another
 *   plan editor on the page; `duplicate()` (Ctrl+D). A copy on the same storey stands two grid steps right and down, on
 *   another in the same place. `names` are the attributes that name a shape (an app's `data-id`): a copy gets one of its own;
 *   `refersBy` are those that say another's name: copied together, they name each other's copies.
 * - **Mirror:** `mirror('x')` swaps left and right, `mirror('y')` top and bottom, about the selection's middle.
 *   `mirrorsBy(attributes, kind, axis)` returns the attributes that change with it (a side's name, say).
 * - **History:** `undo()` / `redo()` (Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z), its own, like
 *   `juel-markdown-editor`'s; `canUndo` / `canRedo`; `history-changed` bubbles.
 * - **API:** `selection` (ids), `select(ids)`, `setAttributes(ids, { name: value | null })`,
 *   `setLevelAttributes(level, { … })` (a storey's name, height), `deleteSelection()`, `fit()`,
 *   `zoom(factor)`, `itemAttributes(id)`, `turnOf(id)` (its degrees; undefined when it doesn't turn or, a polygon,
 *   has no angle of its own) and `turn(ids, degrees)` (by that much, about their middle: one history entry).
 * - **Marks:** `marks`, SVG markup in plan units drawn over the plan (an app's arrows, labels):
 *   not part of `svg`, not pickable, not in the history.
 * - **Plan style:** `planStyle`, CSS for the plan's own shapes on screen only, nested in the
 *   drawing (`[data-fixture="room"]:not([fill]) { fill: #e8e8e8 }`): a look for shapes the
 *   file leaves unstyled, never written to `svg`.
 * - **Underlay:** `underlay` (`PlanUnderlay`), a picture under the grid and the plan to trace over: not part of `svg`,
 *   not pickable, not in the history. Two tools go with it. `underlay`: a drag moves the picture, the arrow keys nudge it (a
 *   tenth of a grid step; Shift: a whole one), and `underlay-changed` `{ underlay }` says where it is now. `measure`: two
 *   ends, by a drag or two clicks, with no snapping, fire `measured` `{ from, to, length }` in plan units; nothing is drawn.
 * - **Thin lines:** a line or polyline that would be too thin to see at this zoom is shown 1.5 px wide (never written to
 *   `svg`), and one with no fill is picked by a press within 5 px of it (a finger: 10).
 * - **Ghosts:** `ghosts` (`PlanGhost[]`), dashed placeholders an app shows for shapes it would
 *   place itself; pressing one draws it into the plan and drags it (`ghost-drawn` `{ ghost, id }`).
 * - **Events:** `plan-changed` `{ svg, reason }` after each change you make;
 *   `selection-changed` `{ ids, attributes }`; `shape-created` `{ id, kind }`.
 *   Setting `svg` from outside fires none of them, and starts a new history.
 */
@customElement('juel-plan-editor')
export class JuelPlanEditor extends LitElement {
    static styles = css`
        :host { display: block; position: relative; overflow: hidden; height: 400px; outline: none;
            background: var(--plan-background, var(--juel-surface, #fff)); touch-action: none; }
        :host(:focus-visible) { box-shadow: inset 0 0 0 2px var(--juel-accent, #3b6fd8); }
        svg.view { width: 100%; height: 100%; display: block; user-select: none; cursor: default; }
        :host([drawing]) svg.view, :host([drawing]) .doc * { cursor: crosshair; }
        :host([panning]) svg.view { cursor: grab; }
        :host([placing]) svg.view, :host([placing]) .doc * { cursor: move; }
        .grid-minor { stroke: var(--plan-grid, rgba(0, 0, 0, .08)); }
        .grid-major { stroke: var(--plan-grid-major, rgba(0, 0, 0, .18)); }
        .doc * { cursor: pointer; }
        .overlay { pointer-events: none; }
        .selected { fill: none; stroke: var(--juel-accent, #3b6fd8); stroke-width: 1.5; stroke-dasharray: 5 3; vector-effect: non-scaling-stroke; }
        .marquee, .draft { fill: color-mix(in srgb, var(--juel-accent, #3b6fd8) 12%, transparent); stroke: var(--juel-accent, #3b6fd8);
            stroke-width: 1.5; vector-effect: non-scaling-stroke; }
        .draft.open { fill: none; }
        .handle { fill: #fff; stroke: var(--juel-accent, #3b6fd8); stroke-width: 1.5; vector-effect: non-scaling-stroke; pointer-events: all; cursor: move; }
        .curve-handle { cursor: grab; }
        .turn-stem { stroke: var(--juel-accent, #3b6fd8); stroke-width: 1.5; vector-effect: non-scaling-stroke; }
        .turn-handle { cursor: grab; }
        .turn-label { fill: var(--juel-accent, #3b6fd8); stroke: var(--plan-background, var(--juel-surface, #fff)); paint-order: stroke;
            text-anchor: middle; dominant-baseline: central; font-weight: 600; }
        .ghost circle { fill: color-mix(in srgb, var(--juel-accent, #3b6fd8) 10%, transparent); stroke: var(--juel-accent, #3b6fd8);
            stroke-width: 1.5; stroke-dasharray: 5 3; vector-effect: non-scaling-stroke; cursor: grab; }
        .ghost text { fill: var(--juel-accent, #3b6fd8); text-anchor: middle; dominant-baseline: central; pointer-events: none; }
        :host([readonly]) .ghost { pointer-events: none; }
        .snap-mark { fill: none; stroke: var(--juel-accent, #3b6fd8); stroke-width: 1.5; vector-effect: non-scaling-stroke; }
    `;

    /** The plan's SVG text. */
    @property({ type: String }) svg = '';
    /** The storey shown (the others faint); new shapes go on it. */
    @property({ type: Number }) level = 0;
    /** Grid step in plan units (0 for none). */
    @property({ type: Number }) grid = 50;
    /** Snap to the grid (corners snap either way). */
    @property({ type: Boolean }) snap = true;
    /** Look, select and zoom, but no changes. */
    @property({ type: Boolean, reflect: true }) readonly = false;
    /** What a click or drag on the plan does. */
    @property({ type: String }) tool: PlanTool = 'select';
    /** Attributes every new shape gets (the app's `data-fixture`, `fill`, `stroke`…); `{id}` in a value is the shape's id. */
    @property({ attribute: false }) newAttributes: Record<string, string> = {};
    /**
     * SVG markup in plan units, drawn over the plan and under the selection: an app's own
     * marks (which way stairs climb, say). Not part of `svg`, not pickable, no history. Not shown while shapes are being turned: the app draws them again at the new angle.
     */
    @property({ attribute: false }) marks = '';
    /**
     * CSS for the plan's shapes on screen only, nested in the drawing, so its selectors match
     * the plan's own elements (`[data-fixture="room"]:not([fill]) { fill: #e8e8e8 }`). Not part
     * of `svg`. A presentation attribute (`fill="…"`) loses to it, so say `:not([fill])`.
     */
    @property({ attribute: false }) planStyle = '';
    /** A picture under the plan to trace over (see `PlanUnderlay`); null for none. The `underlay` tool moves it. */
    @property({ attribute: false }) underlay: PlanUnderlay | null = null;
    /** Placeholders for shapes the app would place itself (see `PlanGhost`): pressing one draws it. */
    @property({ attribute: false }) ghosts: PlanGhost[] = [];
    /** How a shape turns, from its attributes and kind (`rect`, `circle`…): see `TurnBy`. A circle doesn't, unless this says so. */
    @property({ attribute: false }) turnsBy: (attributes: Record<string, string>, kind: string) => TurnBy = (_, kind) => kind === 'circle' ? false : 'transform';

    /** The attribute that holds a polygon's or polyline's curved sides, from its attributes and kind; undefined (as every shape is, unless this says so) for straight sides only. */
    @property({ attribute: false }) curvesBy: (attributes: Record<string, string>, kind: string) => string | undefined = () => undefined;

    /** The attributes that name a shape: a copy gets names of its own (see `renameCopies`). */
    @property({ attribute: false }) names: string[] = [];
    /** The attributes that say other shapes' names, one or a list, with a `#` in front or not. */
    @property({ attribute: false }) refersBy: string[] = [];
    /** What a mirror changes among a shape's attributes, besides its geometry and its angle; null removes one. */
    @property({ attribute: false }) mirrorsBy: (attributes: Record<string, string>, kind: string, axis: MirrorAxis) => Record<string, string | null> = () => ({});

    @state() private view: Box = { x: 0, y: 0, width: 1000, height: 1000 };
    @state() private selected: string[] = [];
    @state() private marquee: Box | null = null;
    /** A shape being drawn: its points so far, and where the pointer is. */
    @state() private draft: { points: Point[]; cursor?: Point } | null = null;
    /** The corner the pointer snapped to, shown as a ring. */
    @state() private snapMark: Point | null = null;
    /** Bumped when the document changes in place, so the overlay is redrawn. */
    @state() private revision = 0;

    @query('svg.view') private viewSvg!: SVGSVGElement;
    @query('g.doc') private docGroup!: SVGGElement;

    /** The plan's root element, without its children (they are live in `g.doc`). */
    private shell?: Element;
    /** The text the editor last read or wrote, so its own `svg` isn't read again. */
    private known = '';
    private history?: HistoryController<string>;
    private spaceDown = false;
    private gesture?: {
        kind: 'move' | 'pan' | 'box' | 'draw' | 'handle' | 'turn' | 'underlay';
        start: Point; last: { dx: number; dy: number }; moved: boolean; screen: { x: number; y: number };
        additive: boolean; before: string[]; handle?: number;
        /** A move that began on a ghost: the ghost's id (committed as one 'draw'). */
        ghost?: string;
        /** The underlay as it was when a drag of it began. */
        underlay?: PlanUnderlay;
        /** A turn: what it's about, where the handle was, the angle it began from, how far it has come, and the shapes as they were. */
        turn?: { centre: Point; handle: Point; from: number; by: number; were: Map<string, Element> };
    };
    /** Fingers down (touch pointers, on screen), the pinch they make, and the draft before the first one. */
    private touches = new Map<number, Point>();
    private pinch?: { distance: number; mid: Point };
    private draftBeforeTouch: { points: Point[]; cursor?: Point } | null = null;

    connectedCallback(): void {
        super.connectedCallback();
        if (!this.hasAttribute('tabindex')) this.tabIndex = 0;
        this.addEventListener('keydown', this.onKeydown);
        this.addEventListener('keyup', this.onKeyup);
    }

    disconnectedCallback(): void {
        super.disconnectedCallback();
        this.removeEventListener('keydown', this.onKeydown);
        this.removeEventListener('keyup', this.onKeyup);
    }

    protected willUpdate(): void { this.drawCurves(); }

    get selection(): string[] { return [...this.selected]; }
    get canUndo(): boolean { return !!this.history?.canUndo; }
    get canRedo(): boolean { return !!this.history?.canRedo; }

    protected updated(changed: Map<string, unknown>): void {
        if (changed.has('svg') && this.svg !== this.known) this.load(this.svg);
        if (changed.has('level')) { this.applyLevelStyle(); this.draft = null; }
        if (changed.has('planStyle')) {
            const style = this.renderRoot.querySelector('style.plan-style');
            if (style) style.textContent = this.planStyle ? `.doc { ${this.planStyle} }` : '';
        }
        if (changed.has('tool')) {
            this.toggleAttribute('drawing', this.tool !== 'select' && this.tool !== 'underlay');
            this.toggleAttribute('placing', this.tool === 'underlay');
            this.draft = null;
            this.snapMark = null;
        }
        if (['svg', 'planStyle', 'revision'].some(k => changed.has(k)) || this.thinAt !== this.perPixel()) {
            this.thinAt = this.perPixel();
            this.showThinLines();
        }
        // The handles and marks are sized in screen pixels, measured before this view was drawn: after a Fit, a zoom or a
        // new size on the page they were as big as the old view made them (159 px, or 1), until the next change.
        const perPixel = this.perPixel();
        if (Math.abs(perPixel - this.drawnPerPixel) > perPixel * 0.01) {
            this.drawnPerPixel = perPixel;
            void Promise.resolve().then(() => this.requestUpdate());
        }
    }
    /** Plan units per screen pixel when the handles were last drawn. */
    private drawnPerPixel = 0;
    /** ...and when the thin lines' width was last worked out. */
    private thinAt = 0;

    // --- the document ----------------------------------------------------

    /** Reads `text` as the plan: a new document and a new history. */
    private load(text: string) {
        let root: Element;
        try { root = parsePlan(text); } catch { return; }
        ensureIds(root);
        this.shell = root.cloneNode(false) as Element;
        this.docGroup.replaceChildren(...Array.from(root.childNodes).map(n => document.importNode(n, true)));
        this.known = this.serialize();
        this.svg = this.known;
        this.selected = [];
        this.draft = null;
        if (this.history) this.history.rebase(this.known);
        else this.history = new HistoryController<string>(this, this.known, { apply: v => this.restore(v) });
        this.applyLevelStyle();
        this.fit();
    }

    /** The document's text now (the root as read, with its live children). */
    private serialize(): string {
        if (!this.shell) return this.svg;
        const root = this.shell.cloneNode(false) as Element;
        for (const node of Array.from(this.docGroup.childNodes)) root.appendChild(root.ownerDocument.importNode(node, true));
        for (const drawn of Array.from(root.querySelectorAll(DrawnCurve))) drawn.remove();
        return serializePlan(root);
    }

    /** The attribute a shape's curved sides are in, when it can have them. */
    private curvesOf(el: Element): string | undefined {
        return el.localName === 'polygon' || el.localName === 'polyline' ? this.curvesBy(attributesOf(el), el.localName) : undefined;
    }

    /**
     * Draws curved sides. SVG draws a polygon's sides straight, so a curved one gets a `<set>` that gives its outline on
     * screen: its own `points` stay its corners, and its look, its place among the others and being picked stay its own.
     * `serialize` leaves the `<set>` out.
     */
    private drawCurves() {
        if (!this.docGroup) return;
        for (const el of this.items()) {
            if (el.localName !== 'polygon' && el.localName !== 'polyline') continue;
            const name = this.curvesOf(el), drawn = el.querySelector(`:scope > ${DrawnCurve}`);
            const to = name && el.hasAttribute(name) ? formatPoints(this.outlineOf(el, name)) : '';
            if ((drawn?.getAttribute('to') ?? '') === to) continue;
            drawn?.remove();
            if (!to) continue;
            const set = document.createElementNS(SvgNs, 'set');
            setAttributesOf(set, { 'data-drawn-curve': 'true', attributeName: 'points', to, begin: '0s' });
            el.appendChild(set);
        }
    }

    /** A polygon's or polyline's outline, its curved sides drawn out, in its own units. */
    private outlineOf(el: Element, name: string): Point[] {
        return curvedPoints(parsePoints(el.getAttribute('points') ?? ''), bulgesOf(el, name), el.localName === 'polygon');
    }

    /** Undo/redo: adopt `text` without a new history, keeping the view. */
    private restore(text: string) {
        const root = parsePlan(text);
        this.shell = root.cloneNode(false) as Element;
        this.docGroup.replaceChildren(...Array.from(root.childNodes).map(n => document.importNode(n, true)));
        this.known = text;
        this.svg = text;
        this.selected = this.selected.filter(id => this.item(id));
        this.revision++;
    }

    /** A change the user made: one history entry, and `plan-changed`. */
    private commit(reason: PlanChangeReason) {
        const text = this.serialize();
        this.known = text;
        this.svg = text;
        this.revision++;
        this.history?.record(text);
        this.dispatchEvent(new CustomEvent('plan-changed', { detail: { svg: text, reason }, bubbles: true, composed: true }));
    }

    private items(): Element[] {
        return this.docGroup ? planItems(this.docGroup) : [];
    }

    private item(id: string): Element | undefined {
        return this.items().find(e => e.id === id);
    }

    /** Items on the storey shown: the ones you can pick, and snap to. */
    private pickable(): Element[] {
        return this.items().filter(e => levelOf(e) === this.level);
    }

    /** Storeys other than `level` faint and unpickable; a rule, so nothing is written to the document. */
    private applyLevelStyle() {
        const style = this.renderRoot.querySelector('style.levels');
        if (!style) return;
        const n = JSON.stringify(String(this.level));
        style.textContent = [
            `.doc > g[data-fixture="level"]:not([data-level=${n}])`,
            `.doc [data-level]:not([data-level=${n}]):not(g[data-fixture="level"])`,
            ...(this.level !== 0 ? [`.doc > :not(g[data-fixture="level"]):not([data-level]):not(defs):not(style)`] : []),
        ].join(',\n') + ' { opacity: .22; pointer-events: none; }';
    }

    // --- API --------------------------------------------------------------

    select(ids: string[]) {
        const next = ids.filter(id => this.item(id));
        if (next.length === this.selected.length && next.every((id, i) => id === this.selected[i])) return;
        this.selected = next;
        this.fireSelection();
    }

    private fireSelection() {
        this.dispatchEvent(new CustomEvent('selection-changed', {
            detail: { ids: [...this.selected], attributes: this.selected.map(id => attributesOf(this.item(id)!)) }, bubbles: true, composed: true,
        }));
    }

    /** An item's attributes, or undefined when there's no such item. */
    itemAttributes(id: string): Record<string, string> | undefined {
        const el = this.item(id);
        return el ? attributesOf(el) : undefined;
    }

    /** Sets (or, with null, removes) attributes on items: one history entry. */
    setAttributes(ids: string[], attributes: Record<string, string | null>) {
        if (this.readonly) return;
        const targets = ids.map(id => this.item(id)).filter((e): e is Element => !!e);
        if (!targets.length) return;
        for (const el of targets) {
            setAttributesOf(el, attributes);
            if (!('transform' in attributes)) centreTurn(el);
        }
        this.commit('attributes');
        // Their attributes changed, and the app may be showing them.
        this.fireSelection();
    }

    /** An item's own angle in degrees, clockwise (0 up to 360); undefined when it doesn't turn, or its points hold it. */
    turnOf(id: string): number | undefined {
        const el = this.item(id), by = el && this.turnBy(el);
        if (!el || !by) return undefined;
        return by === 'transform' && !rectTurn(el) ? undefined : turnOf(el, by);
    }

    /** Turns items by `degrees` (clockwise) about their middle, together: one history entry. */
    turn(ids: string[], degrees: number) {
        const els = ids.map(id => this.item(id)).filter((e): e is Element => !!e);
        const centre = this.middleOf(els);
        if (this.readonly || !centre || !wholeTurn(degrees)) return;
        for (const el of els) this.turnAbout(el, degrees, centre);
        this.commit('turn');
        this.fireSelection();
    }

    /**
     * Sets (or, with null, removes) attributes on storey `level`'s group (made when
     * there's none): its `data-label`, `data-height`… One history entry.
     */
    setLevelAttributes(level: number, attributes: Record<string, string | null>) {
        if (this.readonly) return;
        const group = containerFor(this.docGroup, level, true);
        setAttributesOf(group, attributes);
        this.applyLevelStyle();
        this.commit('attributes');
    }

    /** The attributes on the plan's own root `<svg>`, as a name-to-value map. */
    get planAttributes(): Record<string, string> {
        return Object.fromEntries(Array.from(this.shell?.attributes ?? []).map(a => [a.name, a.value]));
    }

    /**
     * Sets (or, with null, removes) attributes on the plan's root `<svg>`: what's true of the whole plan,
     * not one shape. One history entry.
     */
    setPlanAttributes(attributes: Record<string, string | null>) {
        if (this.readonly || !this.shell) return;
        setAttributesOf(this.shell, attributes);
        this.commit('attributes');
    }

    deleteSelection() {
        if (this.readonly || !this.selected.length) return;
        for (const id of this.selected) this.item(id)?.remove();
        this.select([]);
        this.commit('delete');
    }

    /** The selected shapes, in the plan's own order. */
    private picked(): Element[] { return this.items().filter(e => this.selected.includes(e.id)); }

    get canPaste(): boolean { return !!clipboard && !this.readonly; }

    /** Copies the selection, for `paste()` here or in another plan editor on the page. False when nothing is selected. */
    copy(): boolean {
        const shapes = this.picked();
        if (!shapes.length) return false;
        const text = new XMLSerializer();
        clipboard = { shapes: shapes.map(e => text.serializeToString(e)), editor: this, level: this.level, steps: 0 };
        this.requestUpdate();
        return true;
    }

    cut() {
        if (!this.readonly && this.copy()) this.deleteSelection();
    }

    /** Puts what was copied on the storey shown, selected: one history entry. */
    paste() {
        if (!clipboard || this.readonly) return;
        const same = clipboard.editor === this && clipboard.level === this.level;
        clipboard = { ...clipboard, editor: this, level: this.level, steps: same ? clipboard.steps + 1 : 0 };
        this.putCopies(clipboard.shapes, clipboard.steps);
    }

    /** A copy of the selection beside it, selected: one history entry. What was copied before stays copied. */
    duplicate() {
        if (this.readonly || !this.selected.length) return;
        const text = new XMLSerializer();
        this.putCopies(this.picked().map(e => text.serializeToString(e)), 1);
    }

    private putCopies(shapes: string[], steps: number) {
        const container = containerFor(this.docGroup, this.level), by = Math.max(this.grid, 1) * 2 * steps;
        const copies = shapes.map(shape => {
            const el = document.importNode(new DOMParser().parseFromString(shape, 'image/svg+xml').documentElement, true);
            // Its storey is where it's put, as a new shape's is.
            setAttributesOf(el, { 'data-level': container === this.docGroup && this.level !== 0 ? String(this.level) : null });
            container.appendChild(el);
            translateItem(el, by, by);
            return el;
        });
        renameCopies(this.docGroup, copies, this.names, this.refersBy);
        this.selected = copies.map(e => e.id);
        this.applyLevelStyle();
        this.commit('copy');
        this.fireSelection();
    }

    /** Mirrors the selection about its middle: `x` swaps left and right, `y` top and bottom. One history entry. */
    mirror(axis: MirrorAxis) {
        const els = this.picked(), centre = this.middleOf(els);
        if (this.readonly || !centre) return;
        for (const el of els) {
            const changes = this.mirrorsBy(attributesOf(el), el.localName, axis);
            mirrorItem(el, centre, axis, this.turnBy(el), this.curvesOf(el));
            setAttributesOf(el, changes);
        }
        this.commit('mirror');
        this.fireSelection();
    }

    undo() {
        if (!this.history?.canUndo) return;
        this.history.undo();
        this.dispatchEvent(new CustomEvent('plan-changed', { detail: { svg: this.svg, reason: 'undo' }, bubbles: true, composed: true }));
    }

    /** Forget the steps undone: Redo has nothing, and Undo still reaches everything before (a Show me demo, undone). */
    dropRedo() {
        this.history?.dropRedo();
    }

    redo() {
        if (!this.history?.canRedo) return;
        this.history.redo();
        this.dispatchEvent(new CustomEvent('plan-changed', { detail: { svg: this.svg, reason: 'redo' }, bubbles: true, composed: true }));
    }

    /**
     * A closed shape from outside (a shape from a file, say), as if drawn: `newAttributes` apply, it joins this storey,
     * it's selected, and it's one undo step. `shape-created` says `kind: 'polygon'` when the tool is. Returns its id.
     */
    addPolygon(points: Point[]): string {
        return this.create('polygon', { points: formatPoints(points) }).id;
    }

    /** The view fits the plan (its viewBox, or its items when they reach outside it), with a margin. */
    fit() {
        if (!this.shell) return;
        let box: Box = planBounds(this.shell);
        const content = this.items().map(e => this.boxOf(e)).filter((b): b is Box => !!b);
        if (content.length) box = union([box, ...content]);
        if (this.underlay) box = union([box, this.underlay]);
        const margin = Math.max(box.width, box.height) * 0.04;
        this.view = { x: box.x - margin, y: box.y - margin, width: box.width + margin * 2, height: box.height + margin * 2 };
    }

    /** Zooms by `factor` (> 1 in) about a point in plan units (the view's centre by default). */
    zoom(factor: number, about?: Point) {
        const v = this.view;
        const c = about ?? { x: v.x + v.width / 2, y: v.y + v.height / 2 };
        this.view = { x: c.x - (c.x - v.x) / factor, y: c.y - (c.y - v.y) / factor, width: v.width / factor, height: v.height / factor };
    }

    // --- geometry ---------------------------------------------------------

    /** A point on screen in plan units. */
    private toPlan(clientX: number, clientY: number): Point {
        const ctm = this.docGroup.getScreenCTM();
        const p = ctm ? new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse()) : new DOMPoint(clientX, clientY);
        return { x: p.x, y: p.y };
    }

    /** Plan units per screen pixel at this zoom. */
    private perPixel(): number {
        const ctm = this.docGroup?.getScreenCTM();
        return ctm && ctm.a ? 1 / ctm.a : 1;
    }

    /** An item's bounding box in plan units (its transforms applied). */
    private boxOf(el: Element): Box | null {
        const shape = el as SVGGraphicsElement;
        if (typeof shape.getBBox !== 'function') return null;
        let b: Box;
        const curves = this.curvesOf(el);
        // A curved outline is measured from its points: what's on screen may be a frame behind.
        if (curves && el.hasAttribute(curves)) b = rectOf(this.outlineOf(el, curves));
        else try { b = shape.getBBox(); } catch { return null; }
        const m = this.toDocMatrix(el);
        if (!m) return { x: b.x, y: b.y, width: b.width, height: b.height };
        const corners = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]
            .map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
        const xs = corners.map(p => p.x), ys = corners.map(p => p.y);
        return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
    }

    /** From an element's own units to plan units (its and its groups' transforms). */
    private toDocMatrix(el: Element): DOMMatrix | null {
        const doc = this.docGroup.getScreenCTM(), own = (el as SVGGraphicsElement).getScreenCTM?.();
        return doc && own ? doc.inverse().multiply(own) : null;
    }

    /** The corners of the items on the storey shown, in plan units: what a point snaps to. */
    private snapCorners(exclude?: Element): Point[] {
        const out: Point[] = [];
        for (const el of this.pickable()) {
            if (el === exclude) continue;
            const m = this.toDocMatrix(el.parentElement ?? el);
            for (const c of cornersOf(el)) {
                const p = m ? new DOMPoint(c.x, c.y).matrixTransform(m) : c;
                out.push({ x: p.x, y: p.y });
            }
        }
        return out;
    }

    /**
     * Where a point the pointer is at lands: Shift keeps it at 45° steps from `from`;
     * otherwise a corner nearby, else the grid (when `snap`); Alt, neither.
     */
    private snapPoint(raw: Point, e: { altKey: boolean; shiftKey: boolean }, from?: Point, exclude?: Element): Point {
        this.snapMark = null;
        if (e.altKey) return raw;
        if (e.shiftKey && from) return snapAngle(from, raw);
        const extra = this.draft?.points ?? [];
        const corner = nearestPoint([...this.snapCorners(exclude), ...extra], raw, SnapPx * this.perPixel());
        if (corner) { this.snapMark = corner; return { ...corner }; }
        const step = this.snap ? this.grid : 0;
        return { x: snapTo(raw.x, step), y: snapTo(raw.y, step) };
    }

    /** Where a drag from `start` ends when Shift keeps an oval round: as far across as down, by the longer of the two. */
    private roundTo(start: Point, raw: Point, e: { altKey: boolean }): Point {
        const p = this.snapPoint(raw, { altKey: e.altKey, shiftKey: false }), far = Math.max(Math.abs(p.x - start.x), Math.abs(p.y - start.y));
        this.snapMark = null;
        return { x: start.x + (raw.x < start.x ? -far : far), y: start.y + (raw.y < start.y ? -far : far) };
    }

    /** The item an event landed on: the top-level item it belongs to, on the storey shown. */
    private itemAt(target: EventTarget | null): Element | undefined {
        const pickable = new Set(this.pickable());
        for (let el = target as Element | null; el && el !== this.docGroup; el = el.parentElement) {
            if (pickable.has(el)) return el;
            if (isLevelGroup(el)) return undefined;
        }
        return undefined;
    }

    /** What a press at `p` (plan units) picks: a line within `near` screen px of it that's drawn over what's under the pointer (`under`), else `under`. */
    private lineOver(p: Point, under: Element | undefined, near: number): Element | undefined {
        if (under && LineShapes.includes(under.localName)) return under;
        let best = under, away = near * this.perPixel();
        for (const el of this.pickable()) {
            if (!LineShapes.includes(el.localName) || getComputedStyle(el).fill !== 'none') continue;
            if (under && !(under.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
            const m = this.toDocMatrix(el), curves = this.curvesOf(el);
            const points = (curves && el.hasAttribute(curves) ? this.outlineOf(el, curves) : cornersOf(el)).map(c => m ? new DOMPoint(c.x, c.y).matrixTransform(m) : c);
            const on = nearestEdge(points, false, p, away);
            if (on) { best = el; away = Math.hypot(on.at.x - p.x, on.at.y - p.y); }
        }
        return best;
    }

    /** Lines too thin to see at this zoom are shown `ThinLinePx` wide: a rule, so nothing is written to the document. */
    private showThinLines() {
        const style = this.renderRoot.querySelector('style.thin-lines');
        if (!style || !this.docGroup) return;
        const least = ThinLinePx * this.perPixel();
        style.textContent = '';
        const thin = this.items().filter(el => LineShapes.includes(el.localName) && !!el.id && parseFloat(getComputedStyle(el).strokeWidth) < least);
        if (thin.length) style.textContent = `${thin.map(el => `.doc [id=${JSON.stringify(el.id)}]`).join(',\n')} { stroke-width: ${fmt(least)}px !important; }`;
    }

    // --- drawing ----------------------------------------------------------

    /** Adds a shape on the storey shown, with `newAttributes`: selected, recorded, announced. */
    private create(tag: string, geometry: Record<string, string | number>): Element {
        const el = document.createElementNS(SvgNs, tag);
        for (const [name, value] of Object.entries({ ...this.newAttributes, ...geometry })) el.setAttribute(name, String(value));
        // Its storey: the storey group's, or its own data-level when the group is the root (level 0 with no groups).
        const container = containerFor(this.docGroup, this.level);
        if (container === this.docGroup && this.level !== 0) el.setAttribute('data-level', String(this.level));
        container.appendChild(el);
        ensureIds(this.docGroup);
        // `{id}` in a new attribute's value is the shape's own id (an app's data-id="{id}").
        for (const [name, value] of Object.entries(this.newAttributes))
            if (value.includes('{id}')) el.setAttribute(name, value.split('{id}').join(el.id));
        this.selected = [el.id];
        this.applyLevelStyle();
        this.commit('draw');
        this.fireSelection();
        this.dispatchEvent(new CustomEvent('shape-created', { detail: { id: el.id, kind: this.tool }, bubbles: true, composed: true }));
        return el;
    }

    /** The ghost under a pointer event's target, if any. */
    private ghostAt(target: EventTarget | null): PlanGhost | undefined {
        const id = (target as Element | null)?.closest?.('[data-ghost]')?.getAttribute('data-ghost');
        return id == null ? undefined : this.ghosts.find(g => g.id === id);
    }

    /** A pressed ghost becomes a `<circle>` on its storey (previewed: the gesture's end commits it), selected; the ghost goes. */
    private drawGhost(ghost: PlanGhost) {
        const el = document.createElementNS(SvgNs, 'circle');
        for (const [name, value] of Object.entries({ ...ghost.attributes, cx: fmt(ghost.cx), cy: fmt(ghost.cy), r: fmt(ghost.r) })) el.setAttribute(name, String(value));
        const container = containerFor(this.docGroup, this.level);
        if (container === this.docGroup && this.level !== 0) el.setAttribute('data-level', String(this.level));
        container.appendChild(el);
        ensureIds(this.docGroup);
        this.ghosts = this.ghosts.filter(g => g.id !== ghost.id);
        this.selected = [el.id];
        this.applyLevelStyle();
        this.revision++;
        this.history?.preview(this.serialize());
        this.fireSelection();
    }

    /** The polygon or polyline being drawn is done (a polygon needs three corners, a polyline two). */
    private finishDraft() {
        const d = this.draft;
        this.draft = null;
        this.snapMark = null;
        if (!d) return;
        const closed = this.tool === 'polygon';
        // A double-click adds its last point twice: one copy is enough.
        const points = d.points.filter((p, i) => i === 0 || p.x !== d.points[i - 1].x || p.y !== d.points[i - 1].y);
        if (points.length < (closed ? 3 : 2)) return;
        this.create(closed ? 'polygon' : 'polyline', { points: formatPoints(points) });
    }

    // --- handles ----------------------------------------------------------

    private turnBy(el: Element): TurnBy { return this.turnsBy(attributesOf(el), el.localName); }

    /** Turns one item about a point in plan units. */
    private turnAbout(el: Element, degrees: number, centre: Point) {
        const m = this.toDocMatrix(el.parentElement!)?.inverse();
        const about = m ? new DOMPoint(centre.x, centre.y).matrixTransform(m) : centre;
        turnItem(el, degrees, { x: about.x, y: about.y }, this.turnBy(el));
    }

    /** The middle of some items (plan units): of the box round them. */
    private middleOf(els: Element[]): Point | undefined {
        const boxes = els.map(el => this.boxOf(el)).filter((b): b is Box => !!b);
        if (!boxes.length) return undefined;
        const b = union(boxes);
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    }

    /**
     * The turn handle (plan units): outside the selection, on the side its turn takes the top to, or on the other side
     * when that is off the view. Undefined when nothing selected turns.
     */
    private turnHandle(): { at: Point; stem: Point; centre: Point; from: number } | undefined {
        if (this.readonly || this.tool !== 'select' || !this.selected.length || !this.docGroup) return undefined;
        const held = this.gesture?.turn;
        if (held) return { at: turnPoint(held.handle, held.centre, held.by), stem: held.centre, centre: held.centre, from: held.from };
        const els = this.selected.map(id => this.item(id)).filter((e): e is Element => !!e);
        if (!els.some(el => this.turnBy(el))) return undefined;
        const centre = this.middleOf(els);
        if (!centre) return undefined;
        const one = els.length === 1 ? els[0] : undefined;
        const from = one ? turnOf(one, this.turnBy(one)) : 0;
        const box = union(els.map(el => this.boxOf(el)).filter((b): b is Box => !!b));
        // A turned rect's own height, not that of the box round it (in the plan's units, whatever its groups scale by).
        const corners = one && from && one.localName === 'rect' ? this.handles() : [];
        const half = (corners.length === 4 ? Math.hypot(corners[3].x - corners[0].x, corners[3].y - corners[0].y) : box.height) / 2;
        const gap = TurnGapPx * this.perPixel();
        const place = (side: number) => ({
            at: turnPoint({ x: centre.x, y: centre.y - side * (half + gap) }, centre, from),
            stem: turnPoint({ x: centre.x, y: centre.y - side * half }, centre, from), centre, from,
        });
        const above = place(1), below = place(-1);
        return this.onView(above.at) || !this.onView(below.at) ? above : below;
    }

    /** Whether a point (plan units) shows, with room for a handle round it. */
    private onView(p: Point): boolean {
        const view = this.viewSvg.getBoundingClientRect(), pad = HandlePx * this.perPixel();
        const a = this.toPlan(view.left, view.top), b = this.toPlan(view.right, view.bottom);
        return p.x >= a.x + pad && p.x <= b.x - pad && p.y >= a.y + pad && p.y <= b.y - pad;
    }

    /** The turn handle dragged to `p`: the shapes, as they were when it was pressed, turned that far. */
    private turnTo(turn: NonNullable<NonNullable<JuelPlanEditor['gesture']>['turn']>, start: Point, p: Point, e: { altKey: boolean; shiftKey: boolean }) {
        const angle = (q: Point) => Math.atan2(q.y - turn.centre.y, q.x - turn.centre.x) * 180 / Math.PI;
        let to = turn.from + angle(p) - angle(start);
        if (e.shiftKey) to = Math.round(to / 15) * 15;
        else {
            to = Math.round(to);
            const quarter = Math.round(to / 90) * 90;
            if (!e.altKey && Math.abs(to - quarter) <= TurnSettle) to = quarter;
        }
        turn.by = to - turn.from;
        for (const [id, was] of turn.were) {
            const el = this.item(id);
            if (!el) continue;
            for (const { name } of Array.from(el.attributes)) if (!was.hasAttribute(name)) el.removeAttribute(name);
            for (const { name, value } of Array.from(was.attributes)) if (el.getAttribute(name) !== value) el.setAttribute(name, value);
            this.turnAbout(el, turn.by, turn.centre);
        }
    }

    /** The selected shape's handles, in plan units: corners, points, a radius; then each side's middle, where its sides can curve (null for one too short). */
    private handles(): Point[] { return this.allHandles().filter((h): h is Point => !!h); }

    private allHandles(): (Point | null)[] {
        if (this.selected.length !== 1 || this.readonly) return [];
        const el = this.item(this.selected[0]);
        if (!el || (el.getAttribute('transform') && !rectTurn(el)) || (el.parentElement && (el.parentElement as Element) !== this.docGroup && !isLevelGroup(el.parentElement))) return [];
        const m = this.toDocMatrix(el.parentElement!);
        const toPlan = (p: Point) => { const q = m ? new DOMPoint(p.x, p.y).matrixTransform(m) : p; return { x: q.x, y: q.y }; };
        if (el.localName === 'circle') {
            const n = (a: string) => Number(el.getAttribute(a) ?? 0) || 0;
            return [toPlan({ x: n('cx') + n('r'), y: n('cy') })];
        }
        const corners = ['rect', 'polygon', 'polyline', 'line'].includes(el.localName) ? cornersOf(el) : [], curves = this.curvesOf(el);
        if (!curves) return corners.map(toPlan);
        const least = CurveSidePx * this.perPixel();
        const middles = bulgesOf(el, curves).map((bulge, i) => {
            const a = corners[i], b = corners[(i + 1) % corners.length], from = toPlan(a), to = toPlan(b);
            return bulge || Math.hypot(to.x - from.x, to.y - from.y) >= least ? toPlan(sideMiddle(a, b, bulge)) : null;
        });
        return [...corners.map(toPlan), ...middles];
    }

    /** Which side's curve a handle is for; -1 for a corner's or a point's. */
    private curveSide(el: Element, index: number): number {
        return this.curvesOf(el) ? Math.max(index - cornersOf(el).length, -1) : -1;
    }

    /** A side's curve handle dragged to `p` (plan units). */
    private curveTo(el: Element, side: number, p: Point, settle: boolean) {
        const name = this.curvesOf(el)!, m = this.toDocMatrix(el.parentElement!);
        const local = m ? new DOMPoint(p.x, p.y).matrixTransform(m.inverse()) : p;
        const points = cornersOf(el), a = points[side], b = points[(side + 1) % points.length], bulges = bulgesOf(el, name);
        const bulge = Math.round(bulgeTo(a, b, { x: local.x, y: local.y }) * 100) / 100;
        const off = Math.abs(bulge) * Math.hypot(b.x - a.x, b.y - a.y) / 2 * (m ? Math.hypot(m.a, m.b) : 1);
        bulges[side] = settle && off <= CurveSettlePx * this.perPixel() ? 0 : bulge;
        setBulges(el, name, bulges);
    }

    /** A handle dragged to `p` (plan units): the shape follows. */
    private moveHandle(el: Element, index: number, p: Point) {
        const m = this.toDocMatrix(el.parentElement!)?.inverse();
        const local = m ? new DOMPoint(p.x, p.y).matrixTransform(m) : p;
        const q = { x: local.x, y: local.y };
        const n = (a: string) => Number(el.getAttribute(a) ?? 0) || 0;
        if (el.localName === 'rect') {
            const now = reshapeRect(el, index, q, Math.max(this.grid, 1));
            // Dragged past the opposite corner, the pointer has another corner: the drag goes on with that one.
            if (this.gesture?.kind === 'handle') this.gesture.handle = now;
        } else if (el.localName === 'circle') {
            el.setAttribute('r', fmt(Math.max(0.5, Math.hypot(q.x - n('cx'), q.y - n('cy')))));
        } else if (el.localName === 'line') {
            setAttributesOf(el, index === 0 ? { x1: fmt(q.x), y1: fmt(q.y) } : { x2: fmt(q.x), y2: fmt(q.y) });
        } else {
            const points = parsePoints(el.getAttribute('points') ?? '');
            points[index] = q;
            el.setAttribute('points', formatPoints(points));
        }
    }

    /** The handle under a point (plan units), the nearest where they're close together, or -1. */
    private handleAt(p: Point): number {
        let best = -1, away = HandlePx * this.perPixel();
        this.allHandles().forEach((h, i) => {
            const distance = h ? Math.hypot(h.x - p.x, h.y - p.y) : Infinity;
            if (distance < away || (best < 0 && distance === away)) { best = i; away = distance; }
        });
        return best;
    }

    /**
     * Whether a press at `p` that reaches a handle of `el` is meant for `el` itself: the shape is so small on screen that
     * its handles cover it (a picture on a wall, a light, zoomed out), and `p` is nearer its middle than any handle.
     */
    private pressesMiddle(el: Element, p: Point): boolean {
        const box = this.boxOf(el), middle = this.middleOf([el]);
        if (!box || !middle || Math.hypot(box.width, box.height) > 4 * HandlePx * this.perPixel()) return false;
        const away = Math.hypot(middle.x - p.x, middle.y - p.y);
        return this.handles().every(h => Math.hypot(h.x - p.x, h.y - p.y) > away);
    }

    /** Whether a press at `p` is on the turn handle (a corner's handle nearer the pointer wins). */
    private pressesTurn(p: Point): boolean {
        const turn = this.turnHandle();
        if (!turn) return false;
        const away = Math.hypot(turn.at.x - p.x, turn.at.y - p.y);
        return away <= TurnGrabPx * this.perPixel() && this.handles().every(h => Math.hypot(h.x - p.x, h.y - p.y) > away);
    }

    // --- pointer ----------------------------------------------------------

    private onPointerDown = (e: PointerEvent) => {
        // Not scrolled into view: the pointer's position was measured where the page is now.
        this.focus({ preventScroll: true });
        if (e.pointerType === 'touch') {
            this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (this.touches.size === 1) this.draftBeforeTouch = this.draft;
            if (this.touches.size >= 2) {
                if (this.touches.size === 2) this.startPinch();
                (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
                e.preventDefault();
                return;
            }
        }
        const raw = this.toPlan(e.clientX, e.clientY);
        const base = { start: raw, last: { dx: 0, dy: 0 }, moved: false, screen: { x: e.clientX, y: e.clientY }, additive: e.shiftKey, before: [...this.selected] };
        if (e.button === 1 || this.spaceDown) {
            this.gesture = { kind: 'pan', ...base };
        } else if (e.button !== 0) {
            return;
        } else if (this.tool !== 'select') {
            if (this.readonly) return;
            if (this.tool === 'underlay') { if (this.underlay) this.gesture = { kind: 'underlay', ...base, underlay: this.underlay }; }
            else if (this.tool === 'measure') this.pointerMeasure(raw, base);
            else this.pointerDraw(e, raw, base);
        } else if (!this.readonly && this.ghostAt(e.target)) {
            const ghost = this.ghostAt(e.target)!;
            this.drawGhost(ghost);
            this.gesture = { kind: 'move', ...base, ghost: ghost.id };
        } else if (this.pressesTurn(raw)) {
            const { at, centre, from } = this.turnHandle()!;
            const were = new Map(this.selected.map(id => [id, this.item(id)!.cloneNode(false) as Element]));
            this.gesture = { kind: 'turn', ...base, turn: { centre, handle: at, from, by: 0, were } };
        } else {
            const handle = this.handleAt(raw);
            const el = this.selected.length === 1 ? this.item(this.selected[0]) : undefined;
            const small = handle >= 0 && !!el && !e.altKey && this.pressesMiddle(el, raw);
            if (handle >= 0 && el && !small) {
                // Alt+click on a polygon's or polyline's point removes it (keeping three, or two).
                if (e.altKey && (el.localName === 'polygon' || el.localName === 'polyline')) {
                    const points = parsePoints(el.getAttribute('points') ?? ''), curves = this.curvesOf(el), side = this.curveSide(el, handle);
                    if (side >= 0) {
                        const bulges = bulgesOf(el, curves!);
                        if (!bulges[side]) return;
                        bulges[side] = 0;
                        setBulges(el, curves!, bulges);
                        this.commit('reshape');
                    } else if (points.length > (el.localName === 'polygon' ? 3 : 2)) {
                        const bulges = curves && dropBulge(bulgesOf(el, curves), handle, el.localName === 'polygon');
                        points.splice(handle, 1);
                        if (bulges) setBulges(el, curves!, bulges);
                        el.setAttribute('points', formatPoints(points));
                        this.commit('reshape');
                    }
                    return;
                }
                this.gesture = { kind: 'handle', ...base, handle };
            } else {
                // A small shape's handles lie over it, so what's under the pointer can be a handle: the press is the shape's.
                const hit = small ? this.itemAt(e.target) ?? el : this.lineOver(raw, this.itemAt(e.target), e.pointerType === 'touch' ? LineGrabPx * 2 : LineGrabPx);
                if (hit) {
                    if (e.shiftKey) this.select(this.selected.includes(hit.id) ? this.selected.filter(id => id !== hit.id) : [...this.selected, hit.id]);
                    else if (!this.selected.includes(hit.id)) this.select([hit.id]);
                    this.gesture = this.readonly || !this.selected.includes(hit.id) ? undefined : { kind: 'move', ...base };
                } else {
                    if (!e.shiftKey) this.select([]);
                    this.gesture = { kind: 'box', ...base };
                }
            }
        }
        if (this.gesture) (e.currentTarget as Element).setPointerCapture(e.pointerId);
        e.preventDefault();
    };

    /** Two fingers down: what the first began is undone (a move, a reshape, a box, a drawing's point), and a pinch starts. */
    private startPinch() {
        const g = this.gesture;
        this.gesture = undefined;
        if (g && this.serialize() !== this.known) this.restore(this.known);
        if (g && (g.kind === 'move' || g.kind === 'handle' || g.kind === 'turn')) this.history?.discardPreview();
        if (g?.underlay) this.underlay = g.underlay;
        if (g) this.select(g.before);
        this.marquee = null;
        this.snapMark = null;
        this.draft = this.draftBeforeTouch;
        this.pinch = this.pinchNow();
    }

    /** The two fingers' distance apart and their midpoint, on screen. */
    private pinchNow() {
        const [a, b] = [...this.touches.values()];
        return { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
    }

    /** The fingers moved: the plan under their old midpoint follows it to the new one, zoomed as they spread or close. */
    private pinchTo(next: { distance: number; mid: Point }) {
        const was = this.pinch!, v = this.view, per = this.perPixel();
        const at = this.toPlan(was.mid.x, was.mid.y);
        const f = next.distance / was.distance;
        const dx = (was.mid.x - next.mid.x) * per / f, dy = (was.mid.y - next.mid.y) * per / f;
        this.view = { x: at.x + (v.x - at.x) / f + dx, y: at.y + (v.y - at.y) / f + dy, width: v.width / f, height: v.height / f };
        this.pinch = next;
    }

    /** A press with the measure tool: the first end, or, after a click there, the second. */
    private pointerMeasure(raw: Point, base: Omit<NonNullable<JuelPlanEditor['gesture']>, 'kind'>) {
        const from = this.draft?.points[0];
        if (from) { this.finishMeasure(from, raw); return; }
        this.draft = { points: [raw], cursor: raw };
        this.gesture = { kind: 'draw', ...base };
    }

    /** Both ends are known: `measured`. Two ends in one place measure nothing. */
    private finishMeasure(from: Point, to: Point) {
        const length = Math.hypot(to.x - from.x, to.y - from.y);
        if (length < this.perPixel()) return;
        this.draft = null;
        this.dispatchEvent(new CustomEvent('measured', { detail: { from, to, length }, bubbles: true, composed: true }));
    }

    /** The underlay was moved by hand. */
    private underlayMoved() {
        this.dispatchEvent(new CustomEvent('underlay-changed', { detail: { underlay: this.underlay }, bubbles: true, composed: true }));
    }

    /** A press with a drawing tool: a rect or circle starts, a polygon or polyline gets a point, a point is made. */
    private pointerDraw(e: PointerEvent, raw: Point, base: Omit<NonNullable<JuelPlanEditor['gesture']>, 'kind'>) {
        if (this.tool === 'polygon' || this.tool === 'polyline') {
            const points = this.draft?.points ?? [];
            const p = this.snapPoint(raw, e, points[points.length - 1]);
            // Clicking the first corner again closes a polygon.
            const first = points[0];
            if (this.tool === 'polygon' && first && points.length >= 3 && Math.hypot(p.x - first.x, p.y - first.y) <= SnapPx * this.perPixel()) {
                this.finishDraft();
                return;
            }
            this.draft = { points: [...points, p], cursor: p };
            if (e.detail >= 2) this.finishDraft();
            return;
        }
        const p = this.snapPoint(raw, e);
        if (this.tool === 'point') {
            this.create('circle', { cx: fmt(p.x), cy: fmt(p.y), r: fmt(Math.max(this.grid / 4, 2)) });
            return;
        }
        this.draft = { points: [p], cursor: p };
        this.gesture = { kind: 'draw', ...base, start: p };
    }

    private onPointerMove = (e: PointerEvent) => {
        if (e.pointerType === 'touch' && this.touches.has(e.pointerId)) {
            this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (this.pinch) { if (this.touches.size >= 2) this.pinchTo(this.pinchNow()); return; }
        }
        const g = this.gesture;
        const raw = this.toPlan(e.clientX, e.clientY);
        if (!g) {
            // Drawing a polygon or polyline: the next edge follows the pointer.
            if (this.draft && (this.tool === 'polygon' || this.tool === 'polyline')) {
                const pts = this.draft.points;
                this.draft = { ...this.draft, cursor: this.snapPoint(raw, e, pts[pts.length - 1]) };
            } else if (this.tool === 'measure') {
                if (this.draft) this.draft = { ...this.draft, cursor: raw };
            } else if (this.tool !== 'select' && this.tool !== 'underlay') {
                this.snapPoint(raw, e);
            }
            return;
        }
        if (!g.moved && Math.hypot(e.clientX - g.screen.x, e.clientY - g.screen.y) < 3) return;
        g.moved = true;
        if (g.kind === 'pan') {
            this.view = { ...this.view, x: this.view.x - (raw.x - g.start.x), y: this.view.y - (raw.y - g.start.y) };
            return;
        }
        if (g.kind === 'box') {
            this.marquee = { x: Math.min(g.start.x, raw.x), y: Math.min(g.start.y, raw.y), width: Math.abs(raw.x - g.start.x), height: Math.abs(raw.y - g.start.y) };
            return;
        }
        if (g.kind === 'underlay') {
            const was = g.underlay!;
            this.underlay = { ...was, x: was.x + raw.x - g.start.x, y: was.y + raw.y - g.start.y };
            return;
        }
        if (g.kind === 'draw' && this.tool === 'measure') {
            this.draft = { points: [g.start], cursor: raw };
            return;
        }
        if (g.kind === 'draw') {
            this.draft = { points: [g.start], cursor: this.tool === 'oval' && e.shiftKey ? this.roundTo(g.start, raw, e) : this.snapPoint(raw, e, g.start) };
            return;
        }
        if (g.kind === 'handle') {
            const el = this.item(this.selected[0]);
            if (!el) return;
            const side = this.curveSide(el, g.handle!);
            if (side >= 0) this.curveTo(el, side, raw, !e.altKey);
            else this.moveHandle(el, g.handle!, this.snapPoint(raw, e, undefined, el));
            this.revision++;
            this.history?.preview(this.serialize());
            return;
        }
        if (g.kind === 'turn') {
            this.turnTo(g.turn!, g.start, raw, e);
            this.revision++;
            this.history?.preview(this.serialize());
            return;
        }
        const step = this.snap && !e.altKey ? this.grid : 0;
        const dx = snapTo(raw.x - g.start.x, step), dy = snapTo(raw.y - g.start.y, step);
        if (dx === g.last.dx && dy === g.last.dy) return;
        for (const id of this.selected) { const el = this.item(id); if (el) translateItem(el, dx - g.last.dx, dy - g.last.dy); }
        g.last = { dx, dy };
        this.revision++;
        this.history?.preview(this.serialize());
    };

    private onPointerUp = (e: PointerEvent) => {
        if (e.pointerType === 'touch') {
            this.touches.delete(e.pointerId);
            if (this.pinch) {
                if (this.touches.size < 2) this.pinch = undefined;
                return;
            }
        }
        const g = this.gesture;
        this.gesture = undefined;
        if (!g) return;
        (e.currentTarget as Element).releasePointerCapture?.(e.pointerId);
        if (g.kind === 'move' && g.ghost) {
            this.commit('draw');
            this.dispatchEvent(new CustomEvent('ghost-drawn', { detail: { ghost: g.ghost, id: this.selected[0] }, bubbles: true, composed: true }));
        } else if (g.kind === 'move' && (g.last.dx || g.last.dy)) this.commit('move');
        else if (g.kind === 'move') this.history?.discardPreview();
        if (g.kind === 'handle') { if (g.moved) this.commit('reshape'); else this.history?.discardPreview(); }
        if (g.kind === 'turn') {
            if (g.turn!.by) { this.commit('turn'); this.fireSelection(); } else this.history?.discardPreview();
            this.revision++;
        }
        if (g.kind === 'underlay') { if (g.moved) this.underlayMoved(); return; }
        // A click is the first end only: the next one is the other.
        if (g.kind === 'draw' && this.tool === 'measure') { if (g.moved) this.finishMeasure(g.start, this.draft?.cursor ?? g.start); return; }
        if (g.kind === 'draw') this.finishDrag(g.start, g.moved ? this.draft?.cursor ?? g.start : undefined);
        if (g.kind === 'box') {
            const m = this.marquee;
            this.marquee = null;
            if (m && g.moved) {
                const inside = this.pickable().filter(el => { const b = this.boxOf(el); return b && intersects(b, m); }).map(el => el.id);
                this.select(g.additive ? [...new Set([...g.before, ...inside])] : inside);
            }
        }
    };

    /**
     * A rect or circle drag ended (`end` undefined: a click, which makes one two grid steps across). A rect dragged
     * along one line (no height, or no width, once snapped) keeps its length and is one grid step thick: a thin drag
     * isn't a click.
     */
    private finishDrag(start: Point, end?: Point) {
        this.draft = null;
        this.snapMark = null;
        const step = Math.max(this.grid, 1), size = step * 2;
        if (this.tool === 'rect' || this.tool === 'oval') {
            const r = !end || (end.x === start.x && end.y === start.y) ? { x: start.x, y: start.y, width: size, height: size }
                : end.y === start.y ? { x: Math.min(start.x, end.x), y: start.y, width: Math.abs(end.x - start.x), height: step }
                : end.x === start.x ? { x: start.x, y: Math.min(start.y, end.y), width: step, height: Math.abs(end.y - start.y) }
                : rectFrom(start, end);
            if (this.tool === 'oval') {
                const { points, bulges } = ovalOf(r), curves = this.curvesBy(this.newAttributes, 'polygon');
                this.create('polygon', curves ? { points: formatPoints(points), [curves]: bulges.map(b => fmt(b)).join(' ') } : { points: formatPoints(curvedPoints(points, bulges, true)) });
            } else this.create('rect', { x: fmt(r.x), y: fmt(r.y), width: fmt(r.width), height: fmt(r.height) });
        } else if (this.tool === 'circle') {
            const r = end ? Math.hypot(end.x - start.x, end.y - start.y) : 0;
            this.create('circle', { cx: fmt(start.x), cy: fmt(start.y), r: fmt(r || size / 2) });
        }
    }

    /**
     * A double-click finishes the polygon or polyline being drawn (a press can't tell: a browser's `pointerdown` has no
     * click count). With Select, on an edge of the selected one, it adds a point there.
     */
    private onDoubleClick = (e: MouseEvent) => {
        if (this.draft && (this.tool === 'polygon' || this.tool === 'polyline')) {
            // Its second press left a point on, or a hair from, the first's.
            const points = this.draft.points, [a, b] = points.slice(-2);
            if (b && Math.hypot(b.x - a.x, b.y - a.y) <= SnapPx * this.perPixel()) this.draft = { ...this.draft, points: points.slice(0, -1) };
            // Two corners aren't a polygon yet: they stay, for the next one.
            if (this.tool === 'polyline' || this.draft.points.length !== 2) this.finishDraft();
            return;
        }
        if (this.tool !== 'select' || this.readonly || this.selected.length !== 1) return;
        const el = this.item(this.selected[0]);
        if (!el || el.getAttribute('transform') || (el.localName !== 'polygon' && el.localName !== 'polyline')) return;
        const m = this.toDocMatrix(el.parentElement!)?.inverse();
        const raw = this.toPlan(e.clientX, e.clientY);
        const local = m ? new DOMPoint(raw.x, raw.y).matrixTransform(m) : raw;
        const points = parsePoints(el.getAttribute('points') ?? ''), closed = el.localName === 'polygon', curves = this.curvesOf(el);
        const p = { x: local.x, y: local.y }, near = SnapPx * this.perPixel(), bulges = curves ? bulgesOf(el, curves) : [];
        // On a curved side the point goes on the curve, which keeps its line either side of it (so no snapping).
        for (let side = 0; side < bulges.length; side++) {
            if (!bulges[side]) continue;
            const b = points[(side + 1) % points.length], line = [...sidePoints(points[side], b, bulges[side]), b], on = nearestEdge(line, false, p, near);
            if (!on) continue;
            const from = line[on.index], to = line[on.index + 1];
            const share = (on.index + Math.hypot(on.at.x - from.x, on.at.y - from.y) / Math.hypot(to.x - from.x, to.y - from.y)) / (line.length - 1);
            if (share < 0.02 || share > 0.98) return;
            points.splice(side + 1, 0, on.at);
            el.setAttribute('points', formatPoints(points));
            setBulges(el, curves!, splitBulge(bulges, side, share));
            this.commit('reshape');
            return;
        }
        const edge = nearestEdge(points, closed, p, near);
        // The straight line under a curved side isn't there to be pressed.
        if (!edge || bulges[edge.index]) return;
        const step = this.snap && !e.altKey ? this.grid : 0;
        points.splice(edge.index + 1, 0, { x: snapTo(edge.at.x, step), y: snapTo(edge.at.y, step) });
        el.setAttribute('points', formatPoints(points));
        if (curves) setBulges(el, curves, splitBulge(bulges, edge.index, 0.5));
        this.commit('reshape');
    };

    private onWheel = (e: WheelEvent) => {
        e.preventDefault();
        this.zoom(Math.pow(1.0015, -e.deltaY), this.toPlan(e.clientX, e.clientY));
    };

    // --- keyboard ---------------------------------------------------------

    private onKeydown = (e: KeyboardEvent) => {
        const mod = e.ctrlKey || e.metaKey;
        if (e.key === ' ' && !this.spaceDown) { this.spaceDown = true; this.toggleAttribute('panning', true); e.preventDefault(); return; }
        if (this.draft) {
            if (e.key === 'Enter') { e.preventDefault(); if (this.tool !== 'measure') this.finishDraft(); return; }
            if (e.key === 'Escape') { this.draft = null; this.snapMark = null; return; }
            if (e.key === 'Backspace' || e.key === 'Delete') {
                e.preventDefault();
                const points = this.draft.points.slice(0, -1);
                this.draft = points.length ? { ...this.draft, points } : null;
                return;
            }
        }
        if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); return; }
        if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); this.redo(); return; }
        if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); this.select(this.pickable().map(el => el.id)); return; }
        if (mod && !e.shiftKey && !e.altKey) {
            const key = e.key.toLowerCase();
            if (this.selected.length && 'cxd'.includes(key)) { e.preventDefault(); if (key === 'c') this.copy(); else if (key === 'x') this.cut(); else this.duplicate(); return; }
            if (key === 'v' && this.canPaste) { e.preventDefault(); this.paste(); return; }
        }
        if (e.key === 'Escape') { this.select([]); return; }
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.deleteSelection(); return; }
        if (e.key === '+' || e.key === '=') { this.zoom(1.25); return; }
        if (e.key === '-') { this.zoom(0.8); return; }
        if (e.key === '0') { this.fit(); return; }
        const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        if (arrows[e.key] && this.tool === 'underlay' && this.underlay && !this.readonly) {
            e.preventDefault();
            const step = Math.max(this.grid, 1) / (e.shiftKey ? 1 : 10), [dx, dy] = arrows[e.key];
            this.underlay = { ...this.underlay, x: this.underlay.x + dx * step, y: this.underlay.y + dy * step };
            this.underlayMoved();
            return;
        }
        if (arrows[e.key] && this.selected.length && !this.readonly) {
            e.preventDefault();
            const step = (this.snap && this.grid > 0 ? this.grid : 1) * (e.shiftKey ? 10 : 1);
            for (const id of this.selected) { const el = this.item(id); if (el) translateItem(el, arrows[e.key][0] * step, arrows[e.key][1] * step); }
            this.commit('move');
        }
    };

    private onKeyup = (e: KeyboardEvent) => {
        if (e.key === ' ') { this.spaceDown = false; this.toggleAttribute('panning', false); }
    };

    // --- rendering --------------------------------------------------------

    render() {
        const v = this.view;
        void this.revision;
        return html`<style class="levels"></style><style class="plan-style"></style><style class="thin-lines"></style>
            <svg class="view" viewBox="${v.x} ${v.y} ${v.width} ${v.height}" preserveAspectRatio="xMidYMid meet"
                @pointerdown=${this.onPointerDown} @pointermove=${this.onPointerMove} @pointerup=${this.onPointerUp}
                @pointercancel=${this.onPointerUp} @dblclick=${this.onDoubleClick} @wheel=${this.onWheel} role="img" aria-label="Plan">
                <g class="underlay" pointer-events="none">${this.underlay ? svgTemplate`<image href=${this.underlay.href} x=${this.underlay.x} y=${this.underlay.y}
                    width=${this.underlay.width} height=${this.underlay.height} opacity=${this.underlay.opacity ?? 1} preserveAspectRatio="none"/>` : nothing}</g>
                ${this.renderGrid()}
                <g class="doc"></g>
                <g class="ghosts">${this.ghosts.filter(g => (g.level ?? 0) === this.level).map(g => svgTemplate`<g class="ghost" data-ghost=${g.id}>
                    <circle cx=${g.cx} cy=${g.cy} r=${g.r}></circle>${g.label ? svgTemplate`<text x=${g.cx} y=${g.cy} font-size=${g.r * 0.8}>${g.label}</text>` : nothing}</g>`)}</g>
                <g class="overlay"><g class="marks">${this.marks && this.gesture?.kind !== 'turn' ? unsafeSVG(this.marks) : nothing}</g>${this.renderSelection()}${this.renderDraft()}${this.renderHandles()}</g>
            </svg>`;
    }

    private renderGrid() {
        const step = this.grid;
        if (!(step > 0)) return nothing;
        // The view box is fitted (meet), so the element shows more than it on one axis: the grid
        // covers the view box's own size again on every side.
        const v0 = this.view, side = Math.max(v0.width, v0.height);
        const v = { x: v0.x - side, y: v0.y - side, width: v0.width + side * 2, height: v0.height + side * 2 };
        // Too fine to see at this zoom: only the major lines.
        const minor = v0.width / step < 160;
        const lines = (every: number, cls: string) => {
            const out = [];
            for (let x = Math.ceil(v.x / every) * every; x <= v.x + v.width; x += every) out.push(svgTemplate`<line class=${cls} x1=${x} y1=${v.y} x2=${x} y2=${v.y + v.height} vector-effect="non-scaling-stroke"/>`);
            for (let y = Math.ceil(v.y / every) * every; y <= v.y + v.height; y += every) out.push(svgTemplate`<line class=${cls} x1=${v.x} y1=${y} x2=${v.x + v.width} y2=${y} vector-effect="non-scaling-stroke"/>`);
            return out;
        };
        return svgTemplate`<g class="grid" pointer-events="none">${minor ? lines(step, 'grid-minor') : nothing}${v0.width / (step * 10) < 160 ? lines(step * 10, 'grid-major') : nothing}</g>`;
    }

    private renderSelection() {
        if (!this.docGroup) return nothing;
        const boxes = this.selected.map(id => this.item(id)).filter((e): e is Element => !!e).map(e => this.boxOf(e)).filter((b): b is Box => !!b);
        return svgTemplate`${boxes.map(b => svgTemplate`<rect class="selected" x=${b.x} y=${b.y} width=${b.width} height=${b.height}/>`)}
            ${this.marquee ? svgTemplate`<rect class="marquee" x=${this.marquee.x} y=${this.marquee.y} width=${this.marquee.width} height=${this.marquee.height}/>` : nothing}`;
    }

    private renderDraft() {
        const d = this.draft;
        const mark = this.snapMark ? svgTemplate`<circle class="snap-mark" cx=${this.snapMark.x} cy=${this.snapMark.y} r=${6 * this.perPixel()}/>` : nothing;
        if (!d) return mark;
        const cursor = d.cursor ?? d.points[d.points.length - 1];
        if (this.tool === 'rect') {
            const r = rectFrom(d.points[0], cursor);
            return svgTemplate`<rect class="draft" x=${r.x} y=${r.y} width=${r.width} height=${r.height}/>${mark}`;
        }
        if (this.tool === 'oval') {
            const r = rectFrom(d.points[0], cursor);
            return svgTemplate`<ellipse class="draft" cx=${r.x + r.width / 2} cy=${r.y + r.height / 2} rx=${r.width / 2} ry=${r.height / 2}/>${mark}`;
        }
        if (this.tool === 'circle') {
            return svgTemplate`<circle class="draft" cx=${d.points[0].x} cy=${d.points[0].y} r=${Math.hypot(cursor.x - d.points[0].x, cursor.y - d.points[0].y)}/>${mark}`;
        }
        const points = formatPoints([...d.points, cursor]);
        return this.tool === 'polygon' && d.points.length >= 2
            ? svgTemplate`<polygon class="draft" points=${points}/>${mark}`
            : svgTemplate`<polyline class="draft open" points=${points}/>${mark}`;
    }

    private renderHandles() {
        if (!this.docGroup || this.tool !== 'select') return nothing;
        const size = HandlePx * this.perPixel(), el = this.selected.length === 1 ? this.item(this.selected[0]) : undefined;
        return svgTemplate`${this.renderTurnHandle(size)}${this.allHandles().map((h, i) => !h ? nothing : el && this.curveSide(el, i) >= 0
            ? svgTemplate`<circle class="handle curve-handle" data-handle=${i} cx=${h.x} cy=${h.y} r=${size / 2}><title>Drag to curve this side</title></circle>`
            : svgTemplate`<rect class="handle" data-handle=${i} x=${h.x - size / 2} y=${h.y - size / 2} width=${size} height=${size}/>`)}`;
    }

    private renderTurnHandle(size: number) {
        const turn = this.turnHandle();
        if (!turn) return nothing;
        const { at, stem, from } = turn, held = this.gesture?.turn;
        // Its angle beside it while it's dragged (how far, for shapes with no one angle).
        const out = held ? Math.hypot(at.x - held.centre.x, at.y - held.centre.y) || 1 : 1;
        const lift = 20 * this.perPixel();
        return svgTemplate`<line class="turn-stem" x1=${stem.x} y1=${stem.y} x2=${at.x} y2=${at.y}/>
            <circle class="handle turn-handle" cx=${at.x} cy=${at.y} r=${size * 0.7}><title>Drag to turn it. Hold Shift for steps of 15°</title></circle>
            ${held ? svgTemplate`<text class="turn-label" font-size=${13 * this.perPixel()} stroke-width=${3 * this.perPixel()}
                x=${at.x + (at.x - held.centre.x) / out * lift} y=${at.y + (at.y - held.centre.y) / out * lift}>${wholeTurn(from + held.by)}°</text>` : nothing}`;
    }
}

const fmt = (n: number) => String(Math.round(n * 1000) / 1000);

/** The shapes drawn as lines, when they have no fill. */
const LineShapes = ['line', 'polyline'];
/** The `<set>` that draws a shape's curved sides on screen. */
const DrawnCurve = 'set[data-drawn-curve]';

function rectOf(points: Point[]): Box {
    const xs = points.map(p => p.x), ys = points.map(p => p.y), x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

function union(boxes: Box[]): Box {
    const x = Math.min(...boxes.map(b => b.x)), y = Math.min(...boxes.map(b => b.y));
    return { x, y, width: Math.max(...boxes.map(b => b.x + b.width)) - x, height: Math.max(...boxes.map(b => b.y + b.height)) - y };
}

const intersects = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

declare global {
    interface HTMLElementTagNameMap {
        'juel-plan-editor': JuelPlanEditor;
    }
}
