// cspell:words noninteractive
import {
  type Action,
  getModalPosition,
  getModalSize,
  keepFocusInDialog,
  type ModalPosition,
  type ModalSize,
  moveFocusToDialog,
} from "@flows/shared";
import { clsx } from "clsx";
import { type FC, type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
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

  const [closeRequested, setCloseRequested] = useState(false);
  // Block data can have a string here, or a function that doesn't close the modal
  const onClose =
    typeof props.onClose === "function"
      ? () => {
          setCloseRequested(true);
          props.onClose?.();
        }
      : undefined;
  // Only a modal that the user can close may block the page, and only until they close it
  const isBlockingPage = props.overlay && !!onClose && !closeRequested;

  const modalRef = useRef<HTMLDivElement>(null);
  useCloseOnEscape([modalRef], closeRequested ? undefined : onClose);

  const hasOverlay = useRef(props.overlay);
  useEffect(() => {
    // Without an overlay, the user can keep working with the page
    if (hasOverlay.current && modalRef.current) return moveFocusToDialog(modalRef.current);
  }, []);

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (isBlockingPage && modalRef.current) keepFocusInDialog(modalRef.current, event.nativeEvent);
  };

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
          data-dismissible={isBlockingPage ? "true" : "false"}
          onClick={onClose}
          aria-hidden="true"
        />
      ) : null}

      <div className="flows_basicsV2_modal_wrapper">
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions - keeps Tab inside the dialog */}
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
          aria-modal={isBlockingPage ? "true" : undefined}
          tabIndex={-1}
          onKeyDown={handleKeyDown}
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
