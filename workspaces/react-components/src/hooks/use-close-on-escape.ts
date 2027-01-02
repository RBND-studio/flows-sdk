import { type ClosableComponent, closeOnEscape } from "@flows/shared";
import { useEffect, useRef } from "react";

export const useCloseOnEscape = (component: ClosableComponent): void => {
  const latest = useRef(component);
  useEffect(() => {
    latest.current = component;
  });

  const { isInline } = component;
  useEffect(
    () =>
      closeOnEscape({
        isInline,
        getElement: () => latest.current.getElement(),
        hasOverlay: () => latest.current.hasOverlay(),
        canLeave: () => latest.current.canLeave?.() ?? true,
        getClose: () => latest.current.getClose(),
      }),
    [isInline],
  );
};
