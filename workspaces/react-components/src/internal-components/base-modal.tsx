import {
  type Action,
  createOverlayRef,
  getModalPosition,
  getModalSize,
  type ModalPosition,
  type ModalSize,
  moveFocusToDialog,
} from "@flows/shared";
import { clsx } from "clsx";
import { type FC, type ReactNode, useEffect, useRef, useState } from "react";
import { sanitizeHtml } from "../lib/sanitize-html";
import { Close16 } from "../icons/close16";
import { ActionButton } from "./action-button";
import { IconButton } from "./icon-button";
import { Text } from "./text";
import { Branding } from "./branding";

interface Props {
  title: string;
  body: string;
  overlay: boolean;
  position?: ModalPosition;
  size?: ModalSize;

  dots?: ReactNode;
  primaryButton?: Action;
  secondaryButton?: Action;
  onClose?: () => void;

  showBranding: boolean;
}

export const BaseModal: FC<Props> = (props) => {
  const position = getModalPosition(props.position);
  const size = getModalSize(props.size);
  // Block data can have a string here
  const onClose = typeof props.onClose === "function" ? props.onClose : undefined;

  const [overlayRef] = useState(createOverlayRef);
  const modalRef = useRef<HTMLDivElement>(null);
  const hasOverlay = useRef(props.overlay);
  useEffect(() => {
    // Without an overlay, the user can keep working with the page
    if (hasOverlay.current && modalRef.current) return moveFocusToDialog(modalRef.current);
  }, []);

  const buttons = [];
  if (props.secondaryButton)
    buttons.push(
      <ActionButton key="secondary" action={props.secondaryButton} variant="secondary" />,
    );
  if (props.primaryButton)
    buttons.push(<ActionButton key="primary" action={props.primaryButton} variant="primary" />);

  return (
    <>
      {props.overlay ? (
        <div
          className="flows_basicsV2_modal_overlay"
          onClick={onClose}
          aria-hidden="true"
          ref={overlayRef}
        />
      ) : null}

      <div className="flows_basicsV2_modal_wrapper">
        <div
          className={clsx(
            "flows_basicsV2_modal_modal",
            `flows_basicsV2_modal_${position}`,
            `flows_basicsV2_modal_width_${size}`,
          )}
          ref={modalRef}
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role - <dialog> comes with its own styles and behavior
          role="dialog"
          aria-label={props.title || undefined}
          tabIndex={-1}
        >
          <Text className="flows_basicsV2_modal_title" variant="title">
            {props.title}
          </Text>
          <Text
            className="flows_basicsV2_modal_body"
            variant="body"
            dangerouslySetInnerHTML={{
              __html: sanitizeHtml(props.body),
            }}
          />

          {props.dots ? <div className="flows_basicsV2_modal_dots">{props.dots}</div> : null}

          {buttons.length ? <div className="flows_basicsV2_modal_footer">{buttons}</div> : null}
          {onClose ? (
            <IconButton aria-label="Close" className="flows_basicsV2_modal_close" onClick={onClose}>
              <Close16 />
            </IconButton>
          ) : null}

          {props.showBranding ? (
            <Branding className="flows_basicsV2_modal_branding" component="basicsV2-modal" />
          ) : null}
        </div>
      </div>
    </>
  );
};
