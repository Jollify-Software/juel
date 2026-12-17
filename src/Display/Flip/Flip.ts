import { html, LitElement, unsafeCSS } from "lit";
import { property, customElement } from "lit/decorators";
import style from "bundle-text:./Flip.less";
import { JuelComponent } from "../../_Base/JuelComponent";

@customElement("juel-flip")
export class JuelFlip extends JuelComponent {

    static styles = unsafeCSS(style);

    @property({ type: Boolean })
    vertical;
    /**
     * 
     */
    @property() trigger;

    constructor() {
      super();
      this.vertical = false;
      this.trigger = "click";
    }

    /** The listeners init() added last time, taken off before it adds them again (jQuery's .off() did this). */
    private listening?: AbortController;

    init() {
        // Plain DOM, not jQuery: a website's own file for this element (dist/site/flip.js) has no jQuery.
        const container = this.shadowRoot.getElementById('container');
        const el = this.shadowRoot.getElementById('inner');
        this.listening?.abort();
        this.listening = new AbortController();
        const { signal } = this.listening;
        if (this.vertical) {
            el.classList.add("vertical");
        }

        if (this.trigger === "hover") {
            container.addEventListener("mouseenter", () => el.classList.add("flip"), { signal });
            container.addEventListener("mouseleave", () => el.classList.remove("flip"), { signal });
        } else {
            container.addEventListener("click", () => el.classList.toggle("flip"), { signal });
        }
    }

    ready() {
        this.init();
    }

    render() {

      return html` <div id="container">
        <div id="inner">
          <div class="front" part="front">
            <slot name="front"></slot>
          </div>
          <div class="back" part="back">
            <slot name="back"></slot>
          </div>
        </div>
      </div> `
    }
}