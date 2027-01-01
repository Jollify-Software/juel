import { CSSResultGroup, html, LitElement, PropertyValues, unsafeCSS } from "lit";
import { customElement, property } from "lit/decorators";
import Styles from 'bundle-text:./ScrollTop.less';
import { RippleEffect } from "../../_Utils/RippleEffect";
import { createRef, ref } from "lit/directives/ref";

/**
 * `<juel-scroll-top></juel-scroll-top>`: a round button at the bottom right that goes back to the top of the page. It shows
 * once the page has been scrolled down by `offset` pixels (200). Its look: `--scroll-top-background`, `--scroll-top-color`,
 * `--scroll-top-border`, `--scroll-top-radius`, `--scroll-top-size`, `--scroll-top-hover-background`, `--scroll-top-focus`.
 */
@customElement('juel-scroll-top')
export class JuelScrollTop extends LitElement {

    static styles: CSSResultGroup = unsafeCSS(Styles);

  // Property to control button visibility
  @property({ type: Boolean })
  visible: boolean = false;

  /** How far down the page the button shows, in pixels. */
  @property({ type: Number })
  offset: number = 200;

  /** The button's words, for a screen reader and when it's pointed at. */
  @property()
  label: string = 'Back to the top';

  // Listen for scroll events when the component is connected to the DOM
  connectedCallback() {
    super.connectedCallback();
    window.addEventListener('scroll', this.handleScroll, { passive: true });
    // A page can open part-way down: a link to a section, or coming back to it.
    this.handleScroll();
  }

  protected firstUpdated(_changedProperties: PropertyValues): void {
    RippleEffect.init(this.shadowRoot);
  }

  // Clean up event listeners when the component is disconnected
  disconnectedCallback() {
    window.removeEventListener('scroll', this.handleScroll);
    super.disconnectedCallback();
  }

  // Handle scroll events to toggle visibility of the button
  private handleScroll = () => {
    const scrollTop = document.documentElement.scrollTop || document.body.scrollTop;
    this.visible = scrollTop > this.offset;
  };

  // Scroll to the top of the page, smoothly unless the reader has asked for less movement
  private handleClick(e: MouseEvent) {
    RippleEffect.createRipple(e);
    window.scrollTo({
      top: 0,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }

  // Render the component
  render() {
    return html`
      <button
        type="button"
        class="${this.visible ? 'visible' : ''}"
        @click="${this.handleClick}"
        title=${this.label}
        aria-label=${this.label}
      >
        ↑
      </button>
    `;
  }
}