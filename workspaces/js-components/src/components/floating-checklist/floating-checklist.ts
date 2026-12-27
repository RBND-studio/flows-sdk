import {
  type Action,
  type ChecklistItem as ChecklistItemType,
  type ChecklistPosition,
  type ComponentProps,
  type FlowsProperties,
  type FloatingChecklistProps as LibraryFloatingChecklistProps,
  closeOnEscape,
  trackContentHeight,
} from "@flows/shared";
import { sanitizeHtml } from "../../lib/sanitize-html";
import { html, LitElement } from "lit";
import { property, query, queryAll, state } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { Rocket16 } from "../../icons/rocket-16";
import { Chevron16 } from "../../icons/chevron-16";
import { Text } from "../../internal-components/text";
import { ActionButton } from "../../internal-components/action-button";
import { ChecklistProgress } from "./checklist-progress";
import { ChecklistItem } from "./checklist-item";
import { Branding } from "../../internal-components/branding";

export type FloatingChecklistProps = ComponentProps<LibraryFloatingChecklistProps>;

const CLOSE_TIMEOUT = 300;

class FloatingChecklist extends LitElement implements FloatingChecklistProps {
  @property()
  widgetTitle: string;

  @property()
  position?: ChecklistPosition;

  @property({ type: Boolean })
  defaultOpen = false;

  @property({ type: Boolean })
  hideOnClick = false;

  @property({ type: Boolean })
  openOnItemCompleted = false;

  @property()
  popupTitle: string;

  @property()
  popupDescription: string;

  @property()
  completedTitle: string;

  @property()
  completedDescription: string;

  @property({ type: Object })
  completedButton?: Action;

  prevItems: ChecklistItemType[] | null = null;
  @property({ type: Array })
  items: ChecklistItemType[];

  @property({ type: Object })
  skipButton?: Action;

  @property({ type: Function })
  complete: () => void;

  @property({ type: Function })
  close: () => void;

  @property({ type: Object })
  __flows: FlowsProperties;

  get sessionStorageOpenKey(): string {
    return `floating-checklist-open-${this.__flows.id}`;
  }
  @state()
  private accessor _checklistOpen = false;

  @state()
  private accessor _checklistClosing = false;

  @state()
  private accessor _expandedItemIndex: number | null = null;

  private _closeTimeout: number | null = null;
  handleClose(): void {
    window.clearTimeout(this._closeTimeout ?? undefined);
    this._closeTimeout = null;
    this._checklistClosing = true;
    this._closeTimeout = window.setTimeout(() => {
      this._checklistOpen = false;
      this._checklistClosing = false;
      this._closeTimeout = null;
    }, CLOSE_TIMEOUT);
  }
  handleOpen(): void {
    this._checklistOpen = true;
    this._checklistClosing = false;
    window.clearTimeout(this._closeTimeout ?? undefined);
    this._closeTimeout = null;
  }
  handleClick(): void {
    if (this._checklistOpen && !this._checklistClosing) {
      this.handleClose();
    } else {
      this.handleOpen();
    }
  }

  @query(".flows_basicsV2_floating_checklist_widget_button")
  buttonElement?: HTMLButtonElement;

  @query(".flows_basicsV2_floating_checklist")
  checklistElement?: HTMLElement;

  handleCloseWithFocus(): void {
    this.handleClose();
    // Restore focus to the button after closing
    this.buttonElement?.focus();
  }
  handleItemButtonClick(): void {
    if (this.hideOnClick) this.handleCloseWithFocus();
  }
  handleEscape(): void {
    if (this.checklistElement?.contains(document.activeElement)) this.handleCloseWithFocus();
    else this.handleClose();
  }

  handleToggleExpanded(index: number): void {
    this._expandedItemIndex = this._expandedItemIndex === index ? null : index;
  }

  #contentHeightCleanup: (() => void) | null = null;
  #escapeCleanup: (() => void) | null = null;

  disconnectedCallback(): void {
    super.disconnectedCallback();

    window.clearTimeout(this._closeTimeout ?? undefined);
    this.#contentHeightCleanup?.();
    this.#escapeCleanup?.();
  }

  connectedCallback(): void {
    super.connectedCallback();

    this.#escapeCleanup = closeOnEscape({
      getElements: () =>
        this._checklistOpen && !this._checklistClosing ? [this.checklistElement] : [],
      getClose: () => this.handleEscape.bind(this),
    });

    // Set initial open state from session storage or defaultOpen prop
    const storedValue = window.sessionStorage.getItem(this.sessionStorageOpenKey);
    if (storedValue !== null) {
      this._checklistOpen = storedValue === "true";
    } else {
      this._checklistOpen = this.defaultOpen;
    }
  }

  @queryAll(".flows_basicsV2_floating_checklist_item_content")
  itemContentElements: NodeListOf<HTMLElement>;
  updated(changedProperties: Map<string, unknown>): void {
    this.#contentHeightCleanup?.();
    this.#contentHeightCleanup = trackContentHeight(this.itemContentElements);

    // Store open state in session storage
    if (changedProperties.has("_checklistOpen")) {
      window.sessionStorage.setItem(this.sessionStorageOpenKey, String(this._checklistOpen));
    }

    if (changedProperties.has("items")) {
      if (this.prevItems !== null) {
        this.items.forEach((item, index) => {
          const prevItem = this.prevItems?.at(index);
          if (!prevItem) return;

          // Close the expanded item if it was completed
          if (
            !prevItem.completed.value &&
            item.completed.value &&
            this._expandedItemIndex === index
          ) {
            this._expandedItemIndex = null;
          }

          // Open the checklist if an item was just completed
          if (this.openOnItemCompleted && !prevItem.completed.value && item.completed.value) {
            this.handleOpen();
          }
        });
      }

      // Store previous items to compare on next update
      this.prevItems = this.items;
    }
  }

  createRenderRoot(): this {
    return this;
  }

  render(): unknown {
    // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing -- value can be empty string ""
    const position = this.position || "bottom-right";

    const completedItems = this.items.filter((item) => item.completed.value);
    const isCompleted = this.items.length === completedItems.length;

    return html`
      <div class="flows_basicsV2_floating_checklist" data-position=${position}>
        <button
          type="button"
          class="flows_basicsV2_floating_checklist_widget_button"
          @click=${this.handleClick.bind(this)}
        >
          ${Rocket16({ "aria-hidden": "true" })} ${this.widgetTitle}
          ${Chevron16({
            "aria-hidden": "true",
            "data-open": this._checklistOpen && !this._checklistClosing ? "true" : "false",
            className: "flows_basicsV2_floating_checklist_widget_button_chevron",
          })}
        </button>

        ${
          this._checklistOpen
            ? html`
                <div
                  class="flows_basicsV2_floating_checklist_popover"
                  data-open=${!this._checklistClosing ? "true" : "false"}
                >
                  <div class="flows_basicsV2_floating_checklist_header">
                    ${
                      this.popupTitle
                        ? Text({
                            variant: "title",
                            className: "flows_basicsV2_floating_checklist_title",
                            children: unsafeHTML(sanitizeHtml(this.popupTitle)),
                          })
                        : null
                    }
                    ${
                      this.popupDescription
                        ? Text({
                            variant: "body",
                            children: unsafeHTML(sanitizeHtml(this.popupDescription)),
                          })
                        : null
                    }
                  </div>

                  ${ChecklistProgress({
                    totalItems: this.items.length,
                    completedItems: completedItems.length,
                  })}
                  ${
                    !isCompleted
                      ? html`<div class="flows_basicsV2_floating_checklist_items">
                          ${repeat(
                            this.items,
                            (_item, index) => index,
                            (item, index) =>
                              ChecklistItem({
                                ...item,
                                index,
                                expanded: this._expandedItemIndex === index,
                                toggleExpanded: this.handleToggleExpanded.bind(this),
                                onButtonClick: this.handleItemButtonClick.bind(this),
                              }),
                          )}
                          ${
                            this.skipButton
                              ? html`<div class="flows_basicsV2_floating_checklist_skip_button">
                                  ${ActionButton({ variant: "text", action: this.skipButton })}
                                </div>`
                              : null
                          }
                        </div>`
                      : html`<div class="flows_basicsV2_floating_checklist_completed">
                          <div class="flows_basicsV2_floating_checklist_completed_inner">
                            ${Text({
                              variant: "title",
                              children: this.completedTitle,
                              className: "flows_basicsV2_floating_checklist_completed_title",
                            })}
                            ${Text({
                              variant: "body",
                              children: this.completedDescription,
                              className: "flows_basicsV2_floating_checklist_completed_description",
                            })}
                            ${
                              this.completedButton
                                ? ActionButton({
                                    variant: "primary",
                                    size: "small",
                                    action: this.completedButton,
                                    className: "flows_basicsV2_floating_checklist_completed_button",
                                  })
                                : null
                            }
                          </div>
                        </div>`
                  }
                  ${
                    this.__flows.freeOrg
                      ? Branding({
                          className: "flows_basicsV2_floating_checklist_branding",
                          component: "basicsV2-floating-checklist",
                        })
                      : null
                  }
                </div>
              `
            : null
        }
      </div>
    `;
  }
}

export const BasicsV2FloatingChecklist = FloatingChecklist;
