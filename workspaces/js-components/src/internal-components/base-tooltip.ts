import {
  arrow,
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
  type Side,
} from "@floating-ui/dom";
import type { TooltipScrollPosition } from "@flows/shared";
import {
  type Action,
  canLeave,
  createOverlayRef,
  createPressHold,
  isOverlayReplaced,
  isOverlayShown,
  log,
  positionOverlay,
  type TooltipPlacement,
  tooltipScrollPositionToScrollLogicalPosition,
  tooltipScrollToTarget,
  updateBlockingOverlay,
} from "@flows/shared";
import { clsx } from "clsx";
import { sanitizeHtml } from "../lib/sanitize-html";
import type { TemplateResult } from "lit";
import { html, LitElement, type PropertyValues } from "lit";
import { property, query, queryAll, state } from "lit/decorators.js";
import { ref } from "lit/directives/ref.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { Close16 } from "../icons/close-16";
import { addCloseOnEscape } from "../lib/close-on-escape";
import { observeQuerySelector } from "../lib/query-selector";
import { ActionButton } from "./action-button";
import { IconButton } from "./icon-button";
import { Text } from "./text";
import { Branding } from "./branding";

const TARGET_ELEMENT_DATA_ATTRIBUTE = "data-flows-tooltip-target";

class BaseTooltip extends LitElement {
  @property()
  title: string;
  @property()
  body: string;
  @property()
  targetElement: string;
  @property()
  placement?: TooltipPlacement;
  @property()
  scrollPosition?: TooltipScrollPosition;
  @property({ type: Boolean })
  overlay?: boolean;
  @property({ type: Boolean })
  isStepWaiting?: boolean;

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

  get blockScrollPosition(): ScrollLogicalPosition | undefined {
    return tooltipScrollPositionToScrollLogicalPosition(this.scrollPosition);
  }

  get canLeave(): boolean {
    return canLeave({
      close: this.onClose,
      buttons: [this.primaryButton, this.secondaryButton],
      isStepWaiting: this.isStepWaiting,
    });
  }

  @query(".flows_basicsV2_tooltip_root")
  root: HTMLElement | null;

  @query(".flows_basicsV2_tooltip_tooltip")
  tooltip: HTMLElement | null;

  @queryAll(".flows_basicsV2_tooltip_arrow")
  arrows: [HTMLElement, HTMLElement];

  @query(".flows_basicsV2_tooltip_overlay")
  overlayElement: HTMLElement | null;

  @state()
  private _reference: Element | null = null;
  @state()
  private _isTargetInView = false;
  @state()
  private _enterAnimationEnded = false;
  /** Keeps the page dark between two steps while it scrolls to the target. */
  @state()
  private _keepOverlay = false;

  overlayRef = createOverlayRef();
  autoUpdateCleanup: (() => void) | null = null;
  observerCleanup: (() => void) | null = null;
  scrollToTargetCleanup: (() => void) | null = null;
  private _isScrollInterrupted = false;

  pressHold = createPressHold(
    () => this.tooltip,
    () => {
      this.resumeUpdate?.();
      this.requestUpdate();
    },
  );
  pressHoldCleanup: (() => void) | null = null;
  resumeUpdate: (() => void) | null = null;

  constructor() {
    super();
    addCloseOnEscape(this, {
      getElement: () => this.root,
      hasOverlay: () => isOverlayShown(this.overlayElement),
      canLeave: () => this.canLeave,
      getClose: () => this.onClose,
    });
  }

  observeTarget(): void {
    this.observerCleanup?.();
    this.observerCleanup = observeQuerySelector(this.targetElement, (el) => {
      if (this._reference === el) return;
      this._reference?.removeAttribute(TARGET_ELEMENT_DATA_ATTRIBUTE);
      this._reference = el;
      this._reference?.setAttribute(TARGET_ELEMENT_DATA_ATTRIBUTE, "true");
    });
  }

  /** Updates wait until the end of a press on the tooltip. */
  async scheduleUpdate(): Promise<void> {
    if (this.pressHold.isActive())
      await new Promise<void>((resolve) => {
        this.resumeUpdate = resolve;
      });
    await super.scheduleUpdate();
  }

  willUpdate(changedProperties: PropertyValues): void {
    // The element stays between tour steps, which can have different targets
    if (this.hasUpdated && changedProperties.has("targetElement")) this.observeTarget();
    // Show the enter animation again after the tooltip was hidden
    if (!this._reference) this._enterAnimationEnded = false;
    if (this.startsScrolling(changedProperties))
      this._keepOverlay = Boolean(this.overlayElement) || isOverlayReplaced();
  }

  startsScrolling(changedProperties: PropertyValues): boolean {
    if (!this._reference || !this.blockScrollPosition) return false;
    return (
      this._isScrollInterrupted ||
      changedProperties.has("_reference") ||
      changedProperties.has("scrollPosition")
    );
  }

  updated(changedProperties: PropertyValues): void {
    updateBlockingOverlay();
    if (this.startsScrolling(changedProperties) && this._reference && this.blockScrollPosition) {
      this._isScrollInterrupted = false;
      this.scrollToTargetCleanup?.();
      this.scrollToTargetCleanup = tooltipScrollToTarget({
        reference: this._reference,
        blockScrollPosition: this.blockScrollPosition,
        onTargetInView: () => {
          this._isTargetInView = true;
        },
        onTimeout: () => {
          this._keepOverlay = false;
        },
      });
    }

    const tooltip = this.tooltip;
    const reference = this._reference;
    this.autoUpdateCleanup?.();
    this.autoUpdateCleanup = null;
    const overlay = this.overlayElement;
    const floating = tooltip ?? overlay;
    if (!this.isConnected || !floating || !reference) return;

    this.autoUpdateCleanup = autoUpdate(
      reference,
      floating,
      () => {
        if (this.pressHold.isActive()) return;
        if (overlay) positionOverlay(overlay, reference);
        if (tooltip)
          void updateTooltip({
            reference,
            tooltip,
            arrowEls: this.arrows,
            placement: this.placement,
          });
      },
      { animationFrame: true },
    );

    if (!tooltip) return;
    if (!this._enterAnimationEnded && getComputedStyle(tooltip).animationName === "none")
      this._enterAnimationEnded = true;
  }

  handleAnimationEnd(): void {
    this._enterAnimationEnded = true;
  }

  connectedCallback(): void {
    super.connectedCallback();

    // An element that is moved in the page keeps its target and doesn't scroll to it again
    this._reference?.setAttribute(TARGET_ELEMENT_DATA_ATTRIBUTE, "true");
    this.observeTarget();
    this.pressHoldCleanup = this.pressHold.connect();
    this.resumeUpdate?.();
    this.requestUpdate();
  }
  disconnectedCallback(): void {
    super.disconnectedCallback();

    this._isScrollInterrupted = !this._isTargetInView;
    this._reference?.removeAttribute(TARGET_ELEMENT_DATA_ATTRIBUTE);

    this.autoUpdateCleanup?.();
    this.observerCleanup?.();
    this.scrollToTargetCleanup?.();
    // An update that waits stays there, otherwise a removed tooltip would start its next step
    this.pressHoldCleanup?.();
  }

  firstUpdated(_changedProperties: PropertyValues): void {
    if (!this.targetElement) {
      log.error("Cannot render Tooltip without target element");
    }
  }

  createRenderRoot(): this {
    return this;
  }

  render(): TemplateResult | null {
    const reference = this._reference;
    if (!reference) {
      log.error("Cannot render Tooltip without target element");
      return null;
    }
    // Avoid rendering the tooltip when scrollPosition is defined and the target element is not in view
    const isWaiting = Boolean(this.blockScrollPosition) && !this._isTargetInView;
    if (isWaiting && !(this.overlay && this._keepOverlay)) return null;

    return html`
      <div class="flows_basicsV2_tooltip_root">
        ${
          this.overlay
            ? html`<div
                class="flows_basicsV2_tooltip_overlay"
                data-blocking=${this.canLeave}
                ${ref(this.overlayRef)}
              >
                <div class="flows_basicsV2_tooltip_overlay_blocker"></div>
                <div class="flows_basicsV2_tooltip_overlay_blocker"></div>
                <div class="flows_basicsV2_tooltip_overlay_blocker"></div>
                <div class="flows_basicsV2_tooltip_overlay_blocker"></div>
              </div>`
            : null
        }
        ${isWaiting ? null : this.renderTooltip()}
      </div>
    `;
  }

  renderTooltip(): TemplateResult {
    const buttons = [];
    if (this.secondaryButton)
      buttons.push(ActionButton({ action: this.secondaryButton, variant: "secondary" }));
    if (this.primaryButton)
      buttons.push(ActionButton({ action: this.primaryButton, variant: "primary" }));

    return html`
      <div
        class="flows_basicsV2_tooltip_tooltip"
        data-open=${this._enterAnimationEnded ? "true" : "false"}
        data-overlay=${this.overlay ? "true" : "false"}
        @animationend=${this.handleAnimationEnd.bind(this)}
      >
        ${Text({
          variant: "title",
          className: "flows_basicsV2_tooltip_title",
          children: this.title,
        })}
        ${Text({
          variant: "body",
          className: "flows_basicsV2_tooltip_body",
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
                "aria-label": "Close",
                className: "flows_basicsV2_tooltip_close",
                children: Close16(),
                onClick: this.onClose,
              })
            : null
        }
        ${
          this.showBranding
            ? Branding({
                className: "flows_basicsV2_tooltip_branding",
                component: "basicsV2-tooltip",
              })
            : null
        }

        <div
          class=${clsx("flows_basicsV2_tooltip_arrow", "flows_basicsV2_tooltip_arrow-bottom")}
        ></div>
        <div
          class=${clsx("flows_basicsV2_tooltip_arrow", "flows_basicsV2_tooltip_arrow-top")}
        ></div>
      </div>
    `;
  }
}
const baseTooltipTagName = "flows-base-tooltip";
export const defineBaseTooltip = (): void => {
  if (!customElements.get(baseTooltipTagName))
    customElements.define(baseTooltipTagName, BaseTooltip);
};

const DISTANCE = 4;
const ARROW_SIZE = 6;
const OFFSET_DISTANCE = DISTANCE + ARROW_SIZE;
const BOUNDARY_PADDING = 8;
const ARROW_EDGE_PADDING = 8;

export const updateTooltip = ({
  reference,
  tooltip,
  placement,
  arrowEls,
}: {
  reference: Element;
  tooltip: HTMLElement;
  placement?: TooltipPlacement;
  arrowEls: [HTMLElement, HTMLElement];
}): Promise<void> =>
  computePosition(reference, tooltip, {
    placement,
    middleware: [
      flip({ fallbackPlacements: ["top", "bottom", "left", "right"] }),
      shift({ crossAxis: true, padding: BOUNDARY_PADDING }),
      arrow({ element: arrowEls[0], padding: ARROW_EDGE_PADDING }),
      offset(OFFSET_DISTANCE),
    ],
  }).then(({ x, y, middlewareData, placement: finalPlacement }) => {
    tooltip.style.left = `${x}px`;
    tooltip.style.top = `${y}px`;

    tooltip.setAttribute("data-placement", finalPlacement);

    if (middlewareData.arrow) {
      const staticSide = ((): Side => {
        if (finalPlacement.includes("top")) return "bottom";
        if (finalPlacement.includes("bottom")) return "top";
        if (finalPlacement.includes("left")) return "right";
        return "left";
      })();
      const arrowX = middlewareData.arrow.x;
      const arrowY = middlewareData.arrow.y;

      arrowEls.forEach((arrowEl) => {
        // eslint-disable-next-line eqeqeq -- null check is intended here
        arrowEl.style.left = arrowX != null ? `${arrowX}px` : "";
        // eslint-disable-next-line eqeqeq -- null check is intended here
        arrowEl.style.top = arrowY != null ? `${arrowY}px` : "";
        arrowEl.style.right = "";
        arrowEl.style.bottom = "";
        arrowEl.style[staticSide] = `${-ARROW_SIZE}px`;
      });
    }
  });
