import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';

/**
 * An item in a `juel-menu`: `label` is what's shown; children make a
 * submenu that opens on hover (CSS `:hover`, and `open` while a pointer is
 * over it, so a pointer the page moves itself, such as a demo's, opens it too). Focusable (role="menuitem"), and Enter or
 * Space activates it like a click. `value` is passed on in the menu's
 * `menu-select` event. A submenu opens to the item's right; where that would run off the window, to its left; where
 * neither fits (a phone), below the item, moved along to stay inside the window (`submenu-side`). In a menu that scrolls
 * it's placed on the window, as the menu would cut it off.
 */
@customElement('juel-menu-item')
export class JuelMenuItem extends LitElement {
  /** Its submenu shows: set while a pointer is over the item (pointerenter / pointerleave). */
  @property({ type: Boolean, reflect: true }) open = false;
  @property({ type: String }) label = '';
  @property({ type: String, reflect: true }) value: string | undefined;
  @property({ type: Boolean, reflect: true }) disabled = false;

  static styles = css`
    :host {
      display: block;
      position: relative;
      outline: none;
    }
    :host([disabled]) {
      opacity: 0.5;
      pointer-events: none;
    }
    .item {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: var(--menu-item-padding, 6px 14px);
      cursor: pointer;
      white-space: nowrap;
    }
    .item:hover,
    :host(:focus-visible) .item {
      background: var(--menu-item-hover-background, var(--juel-hover, #eef3ff));
    }
    /* On a touch screen each item is a 44 px target (WCAG 2.5.5); a mouse keeps the compact rows. */
    @media (pointer: coarse) {
      .item { box-sizing: border-box; min-height: 44px; }
    }
    :host(:focus-visible) .item {
      outline: 2px solid var(--juel-focus, var(--primary, #0d6efd));
      outline-offset: -2px;
    }
    .submenu {
      position: absolute;
      top: 0;
      left: 100%;
      display: none;
      background: var(--juel-surface, white);
      border: 1px solid var(--juel-border, #ccc);
      min-width: 160px;
      z-index: 1000;
    }
    :host([submenu-side="left"]) .submenu {
      left: auto;
      right: 100%;
    }
    :host([submenu-side="below"]) .submenu {
      top: 100%;
      left: var(--juel-submenu-shift, 0px);
    }
    :host([submenu-side="window"]) .submenu {
      position: fixed;
      inset: 0 auto auto 0;
      max-height: calc(100vh - 8px);
      overflow: hidden auto;
      box-sizing: border-box;
    }
    :host(:hover) .submenu.has-children,
    :host([open]) .submenu.has-children {
      display: block;
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    if (!this.hasAttribute('role')) this.setAttribute('role', 'menuitem');
    if (!this.hasAttribute('tabindex')) this.setAttribute('tabindex', '-1');
    this.addEventListener('keydown', this.onKeydown);
    this.addEventListener('pointerenter', this.onPointerEnter);
    this.addEventListener('pointerleave', this.onPointerLeave);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener('keydown', this.onKeydown);
    this.removeEventListener('pointerenter', this.onPointerEnter);
    this.removeEventListener('pointerleave', this.onPointerLeave);
    this.open = false;
  }

  private onPointerEnter = () => {
    if (this.querySelector(':scope > juel-menu-item')) this.open = true;
  };

  private onPointerLeave = () => {
    this.open = false;
  };

  updated(changed: Map<string, unknown>) {
    this.setAttribute('aria-disabled', String(this.disabled));
    this.nameSubmenu();
    if (changed.has('open') && this.open) this.placeSubmenu();
  }

  /**
   * To a screen reader, an item with a submenu opens a menu and says whether it's open. Its name is its own label: worked
   * out from what's in it, it would read out the whole submenu. A name the page gave it stays.
   */
  private nameSubmenu() {
    if (!this.renderRoot.querySelector('.submenu.has-children')) return;
    this.setAttribute('aria-haspopup', 'menu');
    this.setAttribute('aria-expanded', String(this.open));
    const name = this.getAttribute('aria-label');
    if (this.label && (name === null || name === this.named)) this.setAttribute('aria-label', this.named = this.label);
  }
  private named: string | null = null;

  /** Right of the item if it fits in the window, else left, else below it, moved along to stay inside (4 px margins). */
  private placeSubmenu() {
    const sub = this.renderRoot.querySelector('.submenu') as HTMLElement | null;
    if (!sub) return;
    this.removeAttribute('submenu-side');
    this.style.removeProperty('--juel-submenu-shift');
    sub.style.left = sub.style.top = '';
    if (this.closest('juel-menu')?.shadowRoot?.querySelector('[part="content"][data-scrolls]')) {
      this.setAttribute('submenu-side', 'window');
      this.placeOnWindow(sub);
      return;
    }
    const width = sub.getBoundingClientRect().width;
    if (!width) return;
    const box = this.getBoundingClientRect();
    const right = document.documentElement.clientWidth - 4;
    if (box.right + width <= right) return;
    if (box.left - width >= 4) {
      this.setAttribute('submenu-side', 'left');
      return;
    }
    this.setAttribute('submenu-side', 'below');
    const shift = Math.max(4 - box.left, Math.min(0, right - (box.left + width)));
    if (shift) this.style.setProperty('--juel-submenu-shift', `${shift}px`);
  }

  /** The same places, in the window's own coordinates: right, left, else below, and up as far as it needs to fit. */
  private placeOnWindow(sub: HTMLElement) {
    const at = sub.getBoundingClientRect(), box = this.getBoundingClientRect();
    if (!at.width) return;
    const right = document.documentElement.clientWidth - 4, bottom = document.documentElement.clientHeight - 4;
    const beside = box.right + at.width <= right ? box.right : box.left - at.width >= 4 ? box.left - at.width : null;
    const left = beside ?? Math.max(4, Math.min(box.left, right - at.width));
    const top = Math.max(4, Math.min(beside === null ? box.bottom : box.top, bottom - at.height));
    // From where it is at 0,0: an ancestor with a transform moves what `fixed` measures from.
    sub.style.left = `${left - at.left}px`;
    sub.style.top = `${top - at.top}px`;
  }

  private onKeydown = (e: KeyboardEvent) => {
    if (e.target !== this || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    this.click();
  };

  firstUpdated() {
    const parent = this.parentElement;

    if (parent && parent.shadowRoot) {
      const submenu = parent.shadowRoot.querySelector('.submenu');
      if (submenu) {
        submenu.classList.add('has-children');
        if (parent instanceof JuelMenuItem) parent.nameSubmenu();
      }
    }
  }

  render() {
    return html`
      <div class="item" part="item">
        <slot name="icon"></slot>
        ${this.label}
      </div>
      <div class="submenu" role="menu" aria-label=${this.label}>
        <slot></slot>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap { 'juel-menu-item': JuelMenuItem }
}
