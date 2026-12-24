import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators';
import { styleMap } from 'lit/directives/style-map';
import { JuelComponent } from '../../_Base/JuelComponent';
import { ChangedEventArgs } from '../../_Core/Events/ChangedEventArgs';
import { EventNames } from '../../_Core/Events/EventNames';

@customElement('juel-check')
export class JuelCheck extends JuelComponent {
  static styles = css`
    :host {
      display: block;
      font-family: Arial, sans-serif;
    }
    .checkbox-container {
      display: flex;
      align-items: center;
      cursor: pointer;
      user-select: none;
    }
    .checkbox-container input[type="checkbox"] {
      appearance: none;
      width: 24px;
      height: 24px;
      /* No margin on the label's side: the gap is the label's own padding, so a click there ticks the box too. */
      margin: 3px 0 3px 4px;
      border: 2px solid var(--juel-accent, var(--primary, #007bff));
      border-radius: 4px;
      outline: none;
      cursor: pointer;
      transition: background-color 0.2s, border-color 0.2s;
    }
    .checkbox-container input[type="checkbox"]:checked {
      background-color: var(--juel-accent, var(--primary, #007bff));
      border-color: var(--juel-accent, var(--primary, #007bff));
    }
    .checkbox-container input[type="checkbox"]:focus-visible {
      outline: 2px solid var(--juel-focus, var(--primary, #007bff));
      outline-offset: 2px;
    }
    .checkbox-container input[type="checkbox"]:checked::after {
      content: '';
      display: block;
      width: 20px;
      height: 20px;
      mask-image: var(--glyph, var(--icon-tick));
      mask-repeat: no-repeat;
      background-color: var(--juel-accent-contrast, white);
    }
    .checkbox-container label {
      display: flex;
      align-items: center;
      align-self: stretch;
      padding-left: 11px;
      font-size: 14px;
      color: inherit;
      cursor: pointer;
    }
  `;

  @property({ type: String })
  label = '';
  @property({ type: String })
  glyph;

  @property({ type: Boolean, reflect: true })
  value = false;

  private _onCheckboxChange(event: Event) {
    const target = event.target as HTMLInputElement;
    this.value = target.checked;
    let args: ChangedEventArgs = {
      value: this.value
    };
    this.fire(EventNames.ValueChanged, args);
  }

  render() {
    let style = {};
    if (this.glyph) {
        style['--glyph'] = `var(--icon-${this.glyph})`;
    }

    return html`
      <div class="checkbox-container" style="${styleMap(style)}">
        <input
          id="checkbox"
          type="checkbox"
          .checked="${this.value}"
          @change="${this._onCheckboxChange}"
        />
        ${this.label ? html`<label for="checkbox">${this.label}</label>` : ''}
      </div>
    `;
  }
}