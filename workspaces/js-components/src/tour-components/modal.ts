import {
  type TourComponentProps,
  type FlowsProperties,
  type TourModalProps,
  type Action,
  type ModalPosition,
  type ModalSize,
} from "@flows/shared";
import { html, LitElement, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { defineBaseModal } from "../internal-components/base-modal";
import { Dots } from "../internal-components/dots";

export type ModalProps = TourComponentProps<TourModalProps>;

defineBaseModal();

class Modal extends LitElement implements ModalProps {
  @property({ type: String })
  title: string;

  @property({ type: String })
  body: string;

  @property({ type: Object })
  primaryButton?: Action;

  @property({ type: Object })
  secondaryButton?: Action;

  @property({ type: Boolean })
  dismissible: boolean;

  @property({ type: Boolean })
  hideOverlay: boolean;

  @property({ type: String })
  position?: ModalPosition;

  @property({ type: String })
  size?: ModalSize;

  @property({ type: Boolean })
  hideProgress: boolean;

  @property({ type: Function })
  continue: () => void;

  @property({ type: Function })
  previous?: () => void;

  @property({ type: Function })
  cancel: () => void;

  __flows: FlowsProperties;

  createRenderRoot(): this {
    return this;
  }

  render(): TemplateResult {
    const dots = !this.hideProgress
      ? Dots({
          count: this.__flows.tourVisibleStepCount ?? 0,
          index: this.__flows.tourVisibleStepIndex ?? 0,
        })
      : undefined;

    return html`<flows-base-modal
      .stepId=${this.__flows.id}
      .title=${this.title}
      .body=${this.body}
      .overlay=${!this.hideOverlay}
      .position=${this.position}
      .size=${this.size}
      .onClose=${this.dismissible ? this.cancel : undefined}
      .primaryButton=${this.primaryButton}
      .secondaryButton=${this.secondaryButton}
      .dots=${dots}
      .showBranding=${this.__flows.freeOrg}
    ></flows-base-modal>`;
  }
}

export const BasicsV2Modal = Modal;
