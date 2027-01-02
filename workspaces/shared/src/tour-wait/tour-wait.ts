import { isValidSelector } from "../matchers";
import { template } from "../template";
import type { TourWait, UserProperties } from "../types";

interface ProcessedTourWait {
  interaction: TourWait["interaction"];
  element: string | undefined;
  page: NonNullable<TourWait["page"]> | undefined;
  ms: number | undefined;
}

export const processTourWait = (
  tourWait: TourWait | null | undefined,
  userProperties: UserProperties,
): ProcessedTourWait | undefined => {
  if (!tourWait) return undefined;

  return {
    interaction: tourWait.interaction,
    element:
      typeof tourWait.element === "string" ? template(tourWait.element, userProperties) : undefined,
    page: tourWait.page
      ? {
          ...tourWait.page,
          value: tourWait.page.value.map((v) => template(v, userProperties)),
        }
      : undefined,
    // `setTimeout` takes `null` as 0, which would skip the step right away
    ms: tourWait.ms ?? undefined,
  };
};

/** Whether the wait can end. One with data that is missing or wrong never does. */
export const canTourWaitEnd = (
  tourWait: TourWait | null | undefined,
  userProperties: UserProperties,
): boolean => {
  if (!tourWait) return false;
  const element =
    typeof tourWait.element === "string" ? template(tourWait.element, userProperties) : undefined;

  switch (tourWait.interaction) {
    case "navigation":
      return true;
    case "delay":
      return typeof tourWait.ms === "number";
    case "click":
      return Boolean(element) && isValidSelector(element ?? "");
    case "dom-element":
    case "not-dom-element":
      // An empty selector always matches
      return element !== undefined && (!element.trim() || isValidSelector(element));
    default:
      return false;
  }
};
