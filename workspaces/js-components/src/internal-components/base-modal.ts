import {
  type Action,
  closeOnEscape,
  getModalPosition,
  getModalSize,
  keepFocusInDialog,
  type ModalPosition,
  type ModalSize,
  moveFocusToDialog,
} from "@flows/shared";
import { clsx } from "clsx";
import { sanitizeHtml } from "../lib/sanitize-html";
import { html, LitElement, type TemplateResult } from "lit";
import { property, query, state } from "lit/decorators.js";
import { ifDefined } from "lit/directives/if-defined.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { Close16 } from "../icons/close-16";
import { ActionButton } from "./action-button";
import { IconButton } from "./icon-button";
import { Text } from "./text";
import { Branding } from "./branding";

class BaseModal extends LitElement {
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

  @state()
  private _closeRequested = false;

  /** Block data can have a string here, or a function that doesn't close the modal. */
  get close(): (() => void) | undefined {
    const { onClose } = this;
    if (typeof onClose !== "function") return undefined;
    return () => {
      this._closeRequested = true;
      onClose();
    };
  }
  /** Only a modal that the user can close may block the page, and only until they close it. */
  get isBlockingPage(): boolean {
    return this.overlay && !!this.close && !this._closeRequested;
  }

  escapeCleanup: (() => void) | null = null;
  restoreFocus: (() => void) | null = null;

  connectedCallback(): void {
    super.connectedCallback();

    this.escapeCleanup = closeOnEscape({
      getElements: () => [this.modal],
      getClose: () => (this._closeRequested ? undefined : this.close),
    });
  }
  disconnectedCallback(): void {
    super.disconnectedCallback();

    this.escapeCleanup?.();
    this.restoreFocus?.();
    this.restoreFocus = null;
  }

  firstUpdated(): void {
    // Without an overlay, the user can keep working with the page
    if (this.overlay && this.modal) this.restoreFocus = moveFocusToDialog(this.modal);
  }

  handleKeyDown(event: KeyboardEvent): void {
    if (this.isBlockingPage && this.modal) keepFocusInDialog(this.modal, event);
  }

  createRenderRoot(): this {
    return this;
  }

  render(): TemplateResult {
    const position = getModalPosition(this.position);
    const size = getModalSize(this.size);

    const overlay = this.overlay
      ? html`<div
          class="flows_basicsV2_modal_overlay"
          data-dismissible=${this.isBlockingPage ? "true" : "false"}
          @click=${this.close}
          aria-hidden="true"
        ></div>`
      : null;

    const buttons = [];
    if (this.secondaryButton)
      buttons.push(ActionButton({ action: this.secondaryButton, variant: "secondary" }));
    if (this.primaryButton)
      buttons.push(ActionButton({ action: this.primaryButton, variant: "primary" }));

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
          aria-modal=${ifDefined(this.isBlockingPage ? "true" : undefined)}
          tabindex="-1"
          @keydown=${this.handleKeyDown.bind(this)}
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
