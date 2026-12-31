import { type Action } from "@flows/shared";
import { type FC, type ReactNode, useRef } from "react";
import { sanitizeHtml } from "../lib/sanitize-html";
import { useCloseOnEscape } from "../hooks/use-close-on-escape";
import { Close16 } from "../icons/close16";
import { ActionButton } from "./action-button";
import { IconButton } from "./icon-button";
import { Text } from "./text";
import { Branding } from "./branding";

interface Props {
  title: string;
  body: string;

  dots?: ReactNode;
  primaryButton?: Action;
  secondaryButton?: Action;
  width?: string;
  tour: boolean;

  onClose?: () => void;

  showBranding: boolean;
}

export const BaseCard: FC<Props> = (props) => {
  const cardRef = useRef<HTMLDivElement>(null);
  useCloseOnEscape({
    getElement: () => cardRef.current,
    hasOverlay: () => false,
    isInline: true,
    getClose: () => props.onClose,
  });

  const buttons = [];
  if (props.primaryButton)
    buttons.push(<ActionButton key="primary" action={props.primaryButton} variant="primary" />);
  if (props.secondaryButton)
    buttons.push(
      <ActionButton key="secondary" action={props.secondaryButton} variant="secondary" />,
    );

  if (props.tour) buttons.reverse();

  const cardWidth = (() => {
    if (Number(props.width) === 0) return undefined;
    if (Number.isNaN(Number(props.width))) return props.width;
    return `${props.width}px`;
  })();

  return (
    <div className="flows_basicsV2_card" style={{ maxWidth: cardWidth }} ref={cardRef}>
      <Text variant="title" className="flows_basicsV2_card_title">
        {props.title}
      </Text>
      <Text
        variant="body"
        dangerouslySetInnerHTML={{
          __html: sanitizeHtml(props.body),
        }}
      />

      {!props.tour && buttons.length ? (
        <div className="flows_basicsV2_card_footer">
          <div className="flows_basicsV2_card_buttons">{buttons}</div>
          {props.showBranding ? (
            <Branding className="flows_basicsV2_card_branding" component="basicsV2-card" />
          ) : null}
        </div>
      ) : null}

      {props.tour && (props.dots ?? buttons.length) ? (
        <>
          <div className="flows_basicsV2_card_footer">
            {props.dots}
            {buttons.length ? (
              <div className="flows_basicsV2_card_buttons_wrapper">
                <div className="flows_basicsV2_card_buttons">{buttons}</div>
              </div>
            ) : null}
          </div>
          {props.showBranding ? (
            <Branding className="flows_basicsV2_card_branding_tour" component="basicsV2-card" />
          ) : null}
        </>
      ) : null}

      {!buttons.length && !props.dots && props.showBranding ? (
        <Branding className="flows_basicsV2_card_branding_no_buttons" component="basicsV2-card" />
      ) : null}

      {props.onClose ? (
        <IconButton
          aria-label="Close"
          className="flows_basicsV2_card_close"
          onClick={props.onClose}
        >
          <Close16 />
        </IconButton>
      ) : null}
    </div>
  );
};
