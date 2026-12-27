import { closeOnEscape } from "@flows/shared";
import { type RefObject, useEffect, useRef } from "react";

/** Closes the component with Escape while `close` is a function. */
export const useCloseOnEscape = (
  refs: RefObject<HTMLElement | null>[],
  close: (() => void) | undefined,
): void => {
  const latest = useRef({ refs, close });
  useEffect(() => {
    latest.current = { refs, close };
  });

  useEffect(
    () =>
      closeOnEscape({
        getElements: () => latest.current.refs.map((ref) => ref.current),
        getClose: () => latest.current.close,
      }),
    [],
  );
};
