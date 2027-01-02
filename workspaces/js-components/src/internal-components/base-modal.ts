import {
  type Action,
  canLeave,
  createDialogFocus,
  createOverlayRef,
  getModalPosition,
  getModalSize,
  type ModalPosition,
  type ModalSize,
  updateBlockingOverlay,
} from "@flows/shared";
import { clsx } from "clsx";
import { addCloseOnEscape } from "../lib/close-on-escape";
import { sanitizeHtml } from "../lib/sanitize-html";
import { html, LitElement, type PropertyValues, type TemplateResult } from "lit";
import { property, query } from "lit/decorators.js";
import { ifDefined } from "lit/directives/if-defined.js";
import { ref } from "lit/directives/ref.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { Close16 } from "../icons/close-16";
import { ActionButton } from "./action-button";
import { IconButton } from "./icon-button";
import { Text } from "./text";
import { Branding } from "./branding";

class BaseModal extends LitElement {
  /** The element stays between the modal steps of a tour. */
  @property({ attribute: false })
  stepId?: string;
  @property()
  title: string;
  @property()
  body: string;
  @property({ type: Boolean })
  overlay: boolean;
  @property()
  position?: ModalPosition;
  @property()
  size?: ModalSize;

  @property({ attribute: false })
  dots?: unknown;
  @property({ attribute: false })
  primaryButton?: Action;
  @property({ attribute: false })
  secondaryButton?: Action;
  @property({ attribute: false })
  onClose?: () => void;

  @property({ type: Boolean })
  showBranding: boolean;

  @query(".flows_basicsV2_modal_modal")
  modal: HTMLElement | null;

  /** Block data can have a string here. */
  get close(): (() => void) | undefined {
    return typeof this.onClose === "function" ? this.onClose : undefined;
  }

  get canLeave(): boolean {
    return canLeave({ close: this.close, buttons: [this.primaryButton, this.secondaryButton] });
  }

  overlayRef = createOverlayRef();
  dialogFocus = createDialogFocus();

  constructor() {
    super();
    addCloseOnEscape(this, {
      getElement: () => this.modal,
      hasOverlay: () => this.overlay,
      canLeave: () => this.canLeave,
      getClose: () => this.close,
    });
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();

    // An element that is only moved is connected again by then
    queueMicrotask(() => {
      if (!this.isConnected) this.dialogFocus.restore();
    });
  }

  updated(changedProperties: PropertyValues): void {
    updateBlockingOverlay();
    // Without an overlay, the user can keep working with the page
    if (!this.overlay || !this.modal) return;
    if (changedProperties.has("overlay") || changedProperties.has("stepId"))
      this.dialogFocus.take(this.modal);
  }

  createRenderRoot(): this {
    return this;
  }

  render(): TemplateResult {
    const position = getModalPosition(this.position);
    const size = getModalSize(this.size);

    const buttons = [];
    if (this.secondaryButton)
      buttons.push(ActionButton({ action: this.secondaryButton, variant: "secondary" }));
    if (this.primaryButton)
      buttons.push(ActionButton({ action: this.primaryButton, variant: "primary" }));

    const overlay = this.overlay
      ? html`<div
          class="flows_basicsV2_modal_overlay"
          data-blocking=${this.canLeave}
          aria-hidden="true"
          ${ref(this.overlayRef)}
        ></div>`
      : null;

    return html`
      ${overlay}
      <div class="flows_basicsV2_modal_wrapper">
        <div
          class=${clsx(
            "flows_basicsV2_modal_modal",
            `flows_basicsV2_modal_${position}`,
            `flows_basicsV2_modal_width_${size}`,
          )}
          role="dialog"
          aria-label=${ifDefined(this.title || undefined)}
          tabindex="-1"
          @focusin=${this.dialogFocus.handleFocusIn}
        >
          ${Text({
            variant: "title",
            className: "flows_basicsV2_modal_title",
            children: this.title,
          })}
          ${Text({
            variant: "body",
            className: "flows_basicsV2_modal_body",
            children: unsafeHTML(sanitizeHtml(this.body)),
          })}
          ${this.dots ? html`<div class="flows_basicsV2_modal_dots">${this.dots}</div>` : null}
          ${
            buttons.length
              ? html`<div class=${"flows_basicsV2_modal_footer"}>${buttons}</div>`
              : null
          }
          ${
            this.close
              ? IconButton({
                  children: Close16(),
                  "aria-label": "Close",
                  className: "flows_basicsV2_modal_close",
                  onClick: this.close,
                })
              : null
          }
          ${
            this.showBranding
              ? Branding({
                  className: "flows_basicsV2_modal_branding",
                  component: "basicsV2-modal",
                })
              : null
          }
        </div>
      </div>
    `;
  }
}
const baseModalTagName = "flows-base-modal";
export const defineBaseModal = (): void => {
  if (!customElements.get(baseModalTagName)) customElements.define(baseModalTagName, BaseModal);
};
