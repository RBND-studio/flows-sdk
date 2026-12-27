import { autoUpdate, computePosition, flip, offset, shift } from "@floating-ui/dom";
import { type Action, closeOnEscape, log, type TooltipPlacement } from "@flows/shared";
import { html, LitElement, type PropertyValues, type TemplateResult } from "lit";
import { property, query, state } from "lit/decorators.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { sanitizeHtml } from "../lib/sanitize-html";
import { Close16 } from "../icons/close-16";
import { observeQuerySelector } from "../lib/query-selector";
import { ActionButton } from "./action-button";
import { IconButton } from "./icon-button";
import { Text } from "./text";
import { Branding } from "./branding";

const CLOSE_TIMEOUT = 300;
const BOUNDARY_PADDING = 8;
const DISTANCE = 4;
const TARGET_ELEMENT_DATA_ATTRIBUTE = "data-flows-hint-target";

class BaseHint extends LitElement {
  @property()
  title: string;
  @property()
  body: string;

  @property()
  targetElement: string;
  @property()
  placement?: TooltipPlacement;
  @property({ type: Number })
  offsetX?: number;
  @property({ type: Number })
  offsetY?: number;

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

  @state()
  private accessor _open = false;

  @state()
  private accessor _tooltipClosing = false;

  private _closeTimeout: number | null = null;
  handleClose(): void {
    if (!this._open || this._tooltipClosing) return;
    this._tooltipClosing = true;
    this._closeTimeout = window.setTimeout(() => {
      this._open = false;
      this._tooltipClosing = false;
      this._closeTimeout = null;
    }, CLOSE_TIMEOUT);
  }
  handleOpen(): void {
    this._open = true;
    this._tooltipClosing = false;
    window.clearTimeout(this._closeTimeout ?? undefined);
    this._closeTimeout = null;
  }
  handleClick(): void {
    if (this._open && !this._tooltipClosing) this.handleClose();
    else this.handleOpen();
  }
  handleEscape(): void {
    if (this.tooltip?.contains(document.activeElement)) this.target.focus();
    this.handleClose();
  }
  handleWindowClick = (event: MouseEvent): void => {
    const target = event.target as Node;
    if (!this.tooltip || !target.isConnected) return;
    if (!this.tooltip.contains(target) && !this.target.contains(target)) this.handleClose();
  };

  @query(".flows_basicsV2_hint_hotspot")
  target: HTMLElement;

  @query(".flows_basicsV2_tooltip_tooltip")
  tooltip?: HTMLElement;

  @state()
  private _reference: Element | null = null;

  targetAutoUpdateCleanup: (() => void) | null = null;
  tooltipAutoUpdateCleanup: (() => void) | null = null;
  observerCleanup: (() => void) | null = null;
  escapeCleanup: (() => void) | null = null;

  observeTarget(): void {
    this.observerCleanup?.();
    this.observerCleanup = observeQuerySelector(this.targetElement, (el) => {
      if (this._reference === el) return;
      this._reference?.removeAttribute(TARGET_ELEMENT_DATA_ATTRIBUTE);
      this._reference = el;
      this._reference?.setAttribute(TARGET_ELEMENT_DATA_ATTRIBUTE, "true");
    });
  }

  connectedCallback(): void {
    super.connectedCallback();

    // Marks the target again when the element is moved in the page
    this._reference = null;
    this.observeTarget();
    window.addEventListener("click", this.handleWindowClick);
    this.escapeCleanup = closeOnEscape({
      getElements: () => (this._open && !this._tooltipClosing ? [this.target, this.tooltip] : []),
      getClose: () => this.handleEscape.bind(this),
    });
  }
  disconnectedCallback(): void {
    super.disconnectedCallback();

    this._reference?.removeAttribute(TARGET_ELEMENT_DATA_ATTRIBUTE);

    window.removeEventListener("click", this.handleWindowClick);
    window.clearTimeout(this._closeTimeout ?? undefined);
    this.targetAutoUpdateCleanup?.();
    this.tooltipAutoUpdateCleanup?.();
    this.observerCleanup?.();
    this.escapeCleanup?.();
  }

  willUpdate(changedProperties: PropertyValues): void {
    if (this.hasUpdated && changedProperties.has("targetElement")) this.observeTarget();
  }

  firstUpdated(_changedProperties: PropertyValues): void {
    if (!this.targetElement) {
      log.error("Cannot render Hint without target element");
    }
  }

  updated(_changedProperties: PropertyValues): void {
    this.targetAutoUpdateCleanup?.();
    this.targetAutoUpdateCleanup = null;
    this.tooltipAutoUpdateCleanup?.();
    this.tooltipAutoUpdateCleanup = null;

    const { _reference: reference, target, tooltip } = this;
    if (!this.isConnected || !reference) return;

    this.targetAutoUpdateCleanup = autoUpdate(
      reference,
      target,
      () =>
        void updateTargetButton({
          reference,
          el: target,
          placement: this.placement,
          offsetX: this.offsetX,
          offsetY: this.offsetY,
        }),
      { animationFrame: true },
    );

    if (!tooltip) return;
    this.tooltipAutoUpdateCleanup = autoUpdate(
      target,
      tooltip,
      () => void updateTooltip({ reference: target, el: tooltip }),
      { animationFrame: true },
    );
  }

  createRenderRoot(): this {
    return this;
  }

  render(): TemplateResult | null {
    if (!this._reference) return null;

    const buttons = [];
    if (this.secondaryButton)
      buttons.push(ActionButton({ action: this.secondaryButton, variant: "secondary" }));
    if (this.primaryButton)
      buttons.push(ActionButton({ action: this.primaryButton, variant: "primary" }));

    return html`
      <button
        aria-label="Open hint"
        type="button"
        class="flows_basicsV2_hint_hotspot"
        @click=${this.handleClick.bind(this)}
      ></button>

      ${
        this._open
          ? html`
              <div
                data-open=${!this._tooltipClosing ? "true" : "false"}
                class="flows_basicsV2_tooltip_tooltip flows_basicsV2_hint_tooltip"
              >
                ${Text({
                  className: "flows_basicsV2_tooltip_title",
                  variant: "title",
                  children: this.title,
                })}
                ${Text({
                  className: "flows_basicsV2_tooltip_body",
                  variant: "body",
                  children: unsafeHTML(sanitizeHtml(this.body)),
                })}
                ${
                  this.dots || Boolean(buttons.length)
                    ? html`<div class="flows_basicsV2_tooltip_footer">
                        ${this.dots}
                        ${
                          buttons.length
                            ? html`<div class="flows_basicsV2_tooltip_buttons_wrapper">
                                <div class="flows_basicsV2_tooltip_buttons">${buttons}</div>
                              </div>`
                            : null
                        }
                      </div>`
                    : null
                }
                ${
                  this.onClose
                    ? IconButton({
                        children: Close16(),
                        className: "flows_basicsV2_tooltip_close",
                        "aria-label": "Close",
                        onClick: this.onClose,
                      })
                    : null
                }
                ${
                  this.showBranding
                    ? Branding({
                        className: "flows_basicsV2_tooltip_branding",
                        component: "basicsV2-hint",
                      })
                    : null
                }
              </div>
            `
          : null
      }
    `;
  }
}
const baseHintTagName = "flows-base-hint";
export const defineBaseHint = (): void => {
  if (!customElements.get(baseHintTagName)) customElements.define(baseHintTagName, BaseHint);
};

export const updateTargetButton = ({
  reference,
  el,
  placement,
  offsetX,
  offsetY,
}: {
  reference: Element;
  el: HTMLElement;
  placement?: TooltipPlacement;
  offsetX?: number;
  offsetY?: number;
}): Promise<void> => {
  return computePosition(reference, el, {
    placement,
  }).then(({ x, y }) => {
    el.style.left = `${x + (offsetX ?? 0)}px`;
    el.style.top = `${y + (offsetY ?? 0)}px`;
  });
};

export const updateTooltip = ({
  el,
  reference,
}: {
  reference: Element;
  el: HTMLElement;
}): Promise<void> => {
  return computePosition(reference, el, {
    placement: "bottom",
    middleware: [
      flip({ fallbackPlacements: ["top", "bottom", "left", "right"] }),
      shift({ crossAxis: true, padding: BOUNDARY_PADDING }),
      offset(DISTANCE),
    ],
  }).then(({ x, y, placement: finalPlacement }) => {
    el.setAttribute("data-placement", finalPlacement);

    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
  });
};
