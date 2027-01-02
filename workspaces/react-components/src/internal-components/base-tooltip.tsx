import {
  arrow,
  flip,
  autoUpdate as floatingAutoUpdate,
  offset,
  shift,
  useFloating,
  type Placement,
  type Side,
} from "@floating-ui/react-dom";
import type { TooltipScrollPosition } from "@flows/shared";
import {
  canLeave,
  createOverlayRef,
  isOverlayReplaced,
  isOverlayShown,
  log,
  positionOverlay,
  tooltipScrollPositionToScrollLogicalPosition,
  tooltipScrollToTarget,
  type Action,
  updateBlockingOverlay,
} from "@flows/shared";
import { clsx } from "clsx";
import { useCallback, useEffect, useMemo, useRef, useState, type FC, type ReactNode } from "react";
import { sanitizeHtml } from "../lib/sanitize-html";
import { useCloseOnEscape } from "../hooks/use-close-on-escape";
import { useFirstRender } from "../hooks/use-first-render";
import { useIsomorphicLayoutEffect } from "../hooks/use-isomorphic-layout-effect";
import { useHeldValue, usePressHold } from "../hooks/use-press-hold";
import { useQuerySelector } from "../hooks/use-query-selector";
import { Close16 } from "../icons/close16";
import { ActionButton } from "./action-button";
import { IconButton } from "./icon-button";
import { Text } from "./text";
import { Branding } from "./branding";

const DISTANCE = 4;
const ARROW_SIZE = 6;
const OFFSET_DISTANCE = DISTANCE + ARROW_SIZE;
const BOUNDARY_PADDING = 8;
const ARROW_EDGE_PADDING = 8;
const TARGET_ELEMENT_DATA_ATTRIBUTE = "data-flows-tooltip-target";

interface Props {
  title: string;
  body: string;
  targetElement: string;
  placement?: Placement;
  scrollPosition?: TooltipScrollPosition;
  overlay?: boolean;
  isStepWaiting?: boolean;

  dots?: ReactNode;
  primaryButton?: Action;
  secondaryButton?: Action;
  onClose?: () => void;

  showBranding: boolean;
}

export const BaseTooltip: FC<Props> = (latestProps) => {
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const pressHold = usePressHold(tooltipRef);
  const props = useHeldValue(pressHold, latestProps);
  const firstRender = useFirstRender();
  const topArrowRef = useRef<HTMLDivElement>(null);
  const bottomArrowRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const [trackOverlay] = useState(createOverlayRef);
  const setOverlay = useCallback(
    (overlay: HTMLDivElement | null): void => {
      overlayRef.current = overlay;
      trackOverlay(overlay);
    },
    [trackOverlay],
  );
  // A live update moves or changes the element without calling its ref
  useIsomorphicLayoutEffect(updateBlockingOverlay);

  const isBlocking = canLeave({
    close: props.onClose,
    buttons: [props.primaryButton, props.secondaryButton],
    isStepWaiting: props.isStepWaiting,
  });
  const rootRef = useRef<HTMLDivElement>(null);
  useCloseOnEscape({
    getElement: () => rootRef.current,
    hasOverlay: () => isOverlayShown(overlayRef.current),
    canLeave: () => isBlocking,
    getClose: () => props.onClose,
  });

  const reference = useHeldValue(pressHold, useQuerySelector(props.targetElement));
  const { refs, middlewareData, placement, x, y, update } = useFloating({
    placement: props.placement,
    elements: { reference },
    whileElementsMounted: (ref, floating, updatePosition) =>
      floatingAutoUpdate(
        ref,
        floating,
        () => {
          if (pressHold.isActive()) return;
          if (overlayRef.current) positionOverlay(overlayRef.current, ref);
          updatePosition();
        },
        { animationFrame: true },
      ),
    middleware: [
      flip({ fallbackPlacements: ["top", "bottom", "left", "right"] }),
      shift({ crossAxis: true, padding: BOUNDARY_PADDING }),
      // oxlint-disable-next-line react/refs
      arrow({ element: bottomArrowRef, padding: ARROW_EDGE_PADDING }),
      offset(OFFSET_DISTANCE),
    ],
  });
  const { setFloating } = refs;
  const setTooltip = useCallback(
    (tooltip: HTMLDivElement | null): void => {
      tooltipRef.current = tooltip;
      setFloating(tooltip);
    },
    [setFloating],
  );
  // The target can move during a press
  useIsomorphicLayoutEffect(update, [update, pressHold.releaseCount]);

  const [enterAnimationEnded, setEnterAnimationEnded] = useState(false);
  useEffect(() => {
    // Show enter animation in tour after the tooltip was hidden because the target element isn't on page
    // oxlint-disable-next-line react/set-state-in-effect
    if (!reference) setEnterAnimationEnded(false);
  }, [reference]);
  useEffect(() => {
    if (enterAnimationEnded) return;
    const el = refs.floating.current;
    if (!el) return;
    const hasAnimation = window.getComputedStyle(el).animationName !== "none";
    if (!hasAnimation) {
      // oxlint-disable-next-line react/set-state-in-effect
      setEnterAnimationEnded(true);
    }
  }, [enterAnimationEnded, refs.floating]);
  const handleAnimationEnd = useCallback((): void => {
    setEnterAnimationEnded(true);
  }, []);

  const staticSide = useMemo((): Side => {
    if (placement.includes("top")) return "bottom";
    if (placement.includes("bottom")) return "top";
    if (placement.includes("left")) return "right";
    return "left";
  }, [placement]);

  useEffect(() => {
    reference?.setAttribute(TARGET_ELEMENT_DATA_ATTRIBUTE, "true");
    return () => {
      reference?.removeAttribute(TARGET_ELEMENT_DATA_ATTRIBUTE);
    };
  }, [reference]);

  const [isTargetInView, setIsTargetInView] = useState(false);
  // Keeps the page dark between two steps while it scrolls to the target
  const [keepOverlay, setKeepOverlay] = useState(false);
  const blockScrollPosition = tooltipScrollPositionToScrollLogicalPosition(props.scrollPosition);
  useIsomorphicLayoutEffect(() => {
    if (!reference || !blockScrollPosition) return;
    // oxlint-disable-next-line react/set-state-in-effect
    setKeepOverlay(Boolean(overlayRef.current) || isOverlayReplaced());
  }, [reference, blockScrollPosition]);
  useEffect(() => {
    if (!reference || !blockScrollPosition) return;

    const cleanup = tooltipScrollToTarget({
      reference,
      blockScrollPosition,
      onTargetInView: () => setIsTargetInView(true),
      onTimeout: () => setKeepOverlay(false),
    });

    return cleanup;
  }, [reference, blockScrollPosition]);

  const isWaiting = Boolean(blockScrollPosition) && !isTargetInView;
  useIsomorphicLayoutEffect(() => {
    const overlay = overlayRef.current;
    if (!reference || !overlay) return;
    // With a tooltip, floating-ui positions both, but not an overlay that shows up later
    if (!isWaiting) {
      positionOverlay(overlay, reference);
      return;
    }

    return floatingAutoUpdate(reference, overlay, () => positionOverlay(overlay, reference), {
      animationFrame: true,
    });
  }, [reference, isWaiting, keepOverlay, props.overlay, pressHold.releaseCount]);

  useEffect(() => {
    if (!props.targetElement) {
      log.error("Cannot render Tooltip without target element");
    }
  }, [props.targetElement]);

  if (!reference) return null;
  // Avoid rendering on client render to prevent hydration issues
  if (firstRender) return null;
  // Avoid rendering the tooltip when scrollPosition is defined and the target element is not in view
  if (isWaiting && !(props.overlay && keepOverlay)) return null;

  if (refs.floating.current) {
    // oxlint-disable-next-line react/immutability
    refs.floating.current.style.left = `${x}px`;
    // oxlint-disable-next-line react/immutability
    refs.floating.current.style.top = `${y}px`;
  }

  const arrowX = middlewareData.arrow?.x;
  const arrowY = middlewareData.arrow?.y;
  // oxlint-disable-next-line react/refs
  [bottomArrowRef, topArrowRef].forEach((arrowRef) => {
    if (!arrowRef.current) return;
    // eslint-disable-next-line eqeqeq -- null check is intended here
    arrowRef.current.style.left = arrowX != null ? `${arrowX}px` : "";
    // eslint-disable-next-line eqeqeq -- null check is intended here
    arrowRef.current.style.top = arrowY != null ? `${arrowY}px` : "";
    arrowRef.current.style.right = "";
    arrowRef.current.style.bottom = "";
    arrowRef.current.style[staticSide] = `${-ARROW_SIZE}px`;
  });

  const buttons = [];
  if (props.secondaryButton)
    buttons.push(
      <ActionButton key="secondary" action={props.secondaryButton} variant="secondary" />,
    );
  if (props.primaryButton)
    buttons.push(<ActionButton key="primary" action={props.primaryButton} variant="primary" />);

  return (
    <div className="flows_basicsV2_tooltip_root" ref={rootRef}>
      {props.overlay ? (
        <div className="flows_basicsV2_tooltip_overlay" data-blocking={isBlocking} ref={setOverlay}>
          <div className="flows_basicsV2_tooltip_overlay_blocker" />
          <div className="flows_basicsV2_tooltip_overlay_blocker" />
          <div className="flows_basicsV2_tooltip_overlay_blocker" />
          <div className="flows_basicsV2_tooltip_overlay_blocker" />
        </div>
      ) : null}
      {isWaiting ? null : (
        <div
          className="flows_basicsV2_tooltip_tooltip"
          ref={setTooltip}
          data-open={enterAnimationEnded ? "true" : "false"}
          data-placement={placement}
          data-overlay={props.overlay ? "true" : "false"}
          onAnimationEnd={handleAnimationEnd}
        >
          <Text className="flows_basicsV2_tooltip_title" variant="title">
            {props.title}
          </Text>
          <Text
            variant="body"
            className="flows_basicsV2_tooltip_body"
            dangerouslySetInnerHTML={{
              __html: sanitizeHtml(props.body),
            }}
          />

          {(props.dots ?? buttons.length) ? (
            <div className="flows_basicsV2_tooltip_footer">
              {props.dots}
              {buttons.length ? (
                <div className="flows_basicsV2_tooltip_buttons_wrapper">
                  <div className="flows_basicsV2_tooltip_buttons">{buttons}</div>
                </div>
              ) : null}
            </div>
          ) : null}

          {props.onClose ? (
            <IconButton
              aria-label="Close"
              className="flows_basicsV2_tooltip_close"
              onClick={props.onClose}
            >
              <Close16 />
            </IconButton>
          ) : null}

          {props.showBranding ? (
            <Branding className="flows_basicsV2_tooltip_branding" component="basicsV2-tooltip" />
          ) : null}

          <div
            className={clsx("flows_basicsV2_tooltip_arrow", "flows_basicsV2_tooltip_arrow-bottom")}
            ref={bottomArrowRef}
          />
          <div
            className={clsx("flows_basicsV2_tooltip_arrow", "flows_basicsV2_tooltip_arrow-top")}
            ref={topArrowRef}
          />
        </div>
      )}
    </div>
  );
};
