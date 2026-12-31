import { createPressHold } from "@flows/shared";
import { type RefObject, useEffect, useRef, useState } from "react";

interface PressHoldState {
  isActive: () => boolean;
  /** Changes with the end of every press. */
  releaseCount: number;
}

/** See `createPressHold`. The component renders again when a press ends. */
export const usePressHold = (elementRef: RefObject<Element | null>): PressHoldState => {
  const [releaseCount, setReleaseCount] = useState(0);
  // oxlint-disable-next-line react/refs - Read when a press starts
  const [{ isActive, connect }] = useState(() =>
    createPressHold(
      () => elementRef.current,
      () => setReleaseCount((count) => count + 1),
    ),
  );
  useEffect(connect, [connect]);
  return { isActive, releaseCount };
};

/** Returns the value from before the press while the user presses on the element. */
export const useHeldValue = <T>({ isActive }: PressHoldState, value: T): T => {
  const held = useRef(value);
  // oxlint-disable-next-line react/refs
  if (!isActive()) held.current = value;
  // oxlint-disable-next-line react/refs
  return held.current;
};
