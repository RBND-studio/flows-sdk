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
