import { type Action } from "@flows/shared";
import { sanitizeHtml } from "../lib/sanitize-html";
import { html, type TemplateResult } from "lit";
import { ref } from "lit/directives/ref.js";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { Close16 } from "../icons/close-16";
import { ActionButton } from "./action-button";
import { IconButton } from "./icon-button";
import { Text } from "./text";
import { Branding } from "./branding";

interface Props {
  title: string;
  body: string;

  dots?: TemplateResult;
  primaryButton?: Action;
  secondaryButton?: Action;
  width?: string;
  tour: boolean;

  onClose?: () => void;

  showBranding: boolean;
}

export const BaseCard = (props: Props): TemplateResult => {
  const buttons = [];
  if (props.primaryButton)
    buttons.push(ActionButton({ action: props.primaryButton, variant: "primary" }));
  if (props.secondaryButton)
    buttons.push(ActionButton({ action: props.secondaryButton, variant: "secondary" }));

  if (props.tour) buttons.reverse();

  const cardWidth = (() => {
    if (Number(props.width) === 0) return undefined;
    if (Number.isNaN(Number(props.width))) return props.width;
    return `${props.width}px`;
  })();

  return html`
    <div
      class="flows_basicsV2_card"
      ${ref((element) => {
        // CSSOM drops invalid values, so extra declarations in the width are never applied
        if (element instanceof HTMLElement) element.style.maxWidth = cardWidth ?? "";
      })}
    >
      ${Text({ variant: "title", className: "flows_basicsV2_card_title", children: props.title })}
      ${Text({
        variant: "body",
        children: unsafeHTML(sanitizeHtml(props.body)),
      })}
      ${
        !props.tour && buttons.length
          ? html`<div class="flows_basicsV2_card_footer">
              <div class="flows_basicsV2_card_buttons">${buttons}</div>
              ${
                props.showBranding
                  ? Branding({
                      className: "flows_basicsV2_card_branding",
                      component: "basicsV2-card",
                    })
                  : null
              }
            </div>`
          : null
      }
      ${
        props.tour && (props.dots ?? buttons.length)
          ? html`<div className="flows_basicsV2_card_footer">
                ${props.dots}
                ${
                  buttons.length
                    ? html`<div className="flows_basicsV2_card_buttons_wrapper">
                        <div className="flows_basicsV2_card_buttons">${buttons}</div>
                      </div>`
                    : null
                }
              </div>
              ${
                props.showBranding
                  ? Branding({
                      className: "flows_basicsV2_card_branding_tour",
                      component: "basicsV2-card",
                    })
                  : null
              }`
          : null
      }
      ${
        !buttons.length && !props.dots && props.showBranding
          ? Branding({
              className: "flows_basicsV2_card_branding_no_buttons",
              component: "basicsV2-card",
            })
          : null
      }
      ${
        props.onClose
          ? IconButton({
              children: Close16(),
              "aria-label": "Close",
              className: "flows_basicsV2_card_close",
              onClick: props.onClose,
            })
          : null
      }
    </div>
  `;
};
