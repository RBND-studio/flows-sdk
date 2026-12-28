import { useEffect, useLayoutEffect } from "react";

/** `useLayoutEffect` that doesn't log a warning in a server render with React 18 and older. */
export const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;
