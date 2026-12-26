import { log } from "./log";
import type { Block, TourStep } from "./types";
import { sum } from "es-toolkit";

export type TourSessionData = {
  onlyRunningTourBlockStateId?: string;
  runningTourBlockStateIds: string[];
};

const SESSION_STORAGE_KEY = "flows-running-tours";

export const getRunningToursFromSessionStorage = (): TourSessionData => {
  try {
    const item = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!item) throw new Error();

    const parsedValue = JSON.parse(item);

    return {
      onlyRunningTourBlockStateId: parsedValue.onlyRunningTourBlockStateId,
      runningTourBlockStateIds: parsedValue.runningTourBlockStateIds.map((blockId: unknown) =>
        String(blockId),
      ),
    };
  } catch {
    return { runningTourBlockStateIds: [] };
  }
};

export const setRunningToursToSessionStorage = (value: TourSessionData): void => {
  try {
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(value));
  } catch {
    log.error("Failed to write to sessionStorage");
  }
};

export const sortToursByPriority = (tours: Block[]): Block[] => {
  return [...tours].sort((a, b) => getTourPriority(b) - getTourPriority(a));
};

const getTourPriority = (block: Block): number => {
  const tourTriggerValue = sum(
    block.tour_trigger?.$and?.map((expr) => {
      if (expr.type === "click") return 10;
      return 1;
    }) ?? [],
  );

  return tourTriggerValue;
};

export const getHighestPriorityRunningTour = (
  tours: { block: Block; activeStep?: TourStep }[],
): Block | undefined => {
  const runningToursWithComponentActiveStep = tours.filter((tour) =>
    Boolean(tour.activeStep?.type === "tour-component"),
  );
  const sortedTours = sortToursByPriority(
    runningToursWithComponentActiveStep.map((tour) => tour.block),
  );

  const highestPriorityTour = sortedTours.at(0);
  return highestPriorityTour;
};

export const shouldTourOverrideOnlyRunning = (block: Block): boolean => {
  const hasClickTrigger = block.tour_trigger?.$and?.some((expr) => expr.type === "click");
  return !!hasClickTrigger;
};

/**
 * Skips steps without a component, like wait steps, because they show nothing to go back to.
 * Returns 0 when no step before the current one has a component.
 */
export const getPreviousTourStepIndex = (block: Block, currentIndex: number): number => {
  let index = Math.max(currentIndex - 1, 0);
  while (index > 0 && !block.tourBlocks?.at(index)?.componentType) index -= 1;
  return index;
};

export const hasActiveTourSession = (props: {
  block: Block;
  currentTourIndex: number;
}): boolean => {
  const { block, currentTourIndex } = props;
  return !!block.tourSessionEndAction && currentTourIndex > 0;
};
