import { useState } from "react";
import { useIsomorphicLayoutEffect } from "./use-isomorphic-layout-effect";

export const useFirstRender = (): boolean => {
  const [firstRender, setFirstRender] = useState(true);

  // Renders again before the browser paints, so a tour step replaces the last one without a gap
  useIsomorphicLayoutEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    setFirstRender(false);
  }, []);

  return firstRender;
};
