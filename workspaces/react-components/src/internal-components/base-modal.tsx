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
import { type FC, type ReactNode, useEffect, useRef, useState } from "react";
import { sanitizeHtml } from "../lib/sanitize-html";
import { useCloseOnEscape } from "../hooks/use-close-on-escape";
import { useIsomorphicLayoutEffect } from "../hooks/use-isomorphic-layout-effect";
import { Close16 } from "../icons/close16";
import { ActionButton } from "./action-button";
import { IconButton } from "./icon-button";
import { Text } from "./text";
import { Branding } from "./branding";

interface Props {
  /** The component stays between the modal steps of a tour. */
  stepId?: string;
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
  // A live update moves or changes the element without calling its ref
  useIsomorphicLayoutEffect(updateBlockingOverlay);
  const modalRef = useRef<HTMLDivElement>(null);
  const [dialogFocus] = useState(createDialogFocus);
  useEffect(() => {
    // Without an overlay, the user can keep working with the page
    if (props.overlay && modalRef.current) dialogFocus.take(modalRef.current);
  }, [dialogFocus, props.overlay, props.stepId]);
  useEffect(() => dialogFocus.restore, [dialogFocus]);
  const isBlocking = canLeave({
    close: onClose,
    buttons: [props.primaryButton, props.secondaryButton],
  });
  useCloseOnEscape({
    getElement: () => modalRef.current,
    hasOverlay: () => props.overlay,
    canLeave: () => isBlocking,
    getClose: () => onClose,
  });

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
          data-blocking={isBlocking}
          aria-hidden="true"
          ref={overlayRef}
        />
      ) : null}

      <div className="flows_basicsV2_modal_wrapper">
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions - Only remembers where the focus comes from */}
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
          onFocus={dialogFocus.handleFocusIn}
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
