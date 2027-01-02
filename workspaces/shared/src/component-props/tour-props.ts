import { mapValues } from "es-toolkit";
import { template } from "../template";
import { canTourWaitEnd } from "../tour-wait/tour-wait";
import type { TourComponentProps, TourStep, UserProperties } from "../types";
import { checkActionUrls, createActionBase, setBlockProperty } from "./component-props-shared";

export const createTourComponentProps = ({
  tourSteps,
  tourStep,
  currentIndex,
  freeOrg,
  userProperties,
  handleCancel,
  handleContinue,
  handlePrevious,
}: {
  tourSteps: TourStep[];
  tourStep: TourStep;
  currentIndex: number;
  freeOrg: boolean;
  userProperties: UserProperties;
  handleContinue: () => void;
  handlePrevious: () => void;
  handleCancel: () => void;
}): TourComponentProps<object> => {
  const isFirstStep = currentIndex === 0;

  const processData = (value: unknown): unknown => {
    if (typeof value === "string") {
      return template(value, userProperties);
    }
    if (Array.isArray(value)) {
      return value.map((item: unknown) => {
        if (item && typeof item === "object") {
          return mapValues(item, processData);
        }

        return item;
      });
    }

    return value;
  };

  const data = mapValues(tourStep.data, processData);

  for (const propMeta of tourStep.propertyMeta ?? []) {
    if (propMeta.type === "action") {
      const propValue = createActionBase({ propMeta, userProperties });

      const { exitNode } = propMeta.value;
      propValue.isExit =
        exitNode === "continue" ||
        exitNode === "cancel" ||
        (exitNode === "previous" && !isFirstStep);
      if (exitNode) {
        // eslint-disable-next-line @typescript-eslint/require-await -- needed for the callAction to return Promise
        propValue.callAction = async () => {
          if (exitNode === "continue") handleContinue();
          if (exitNode === "previous") handlePrevious();
          if (exitNode === "cancel") handleCancel();
        };
      }

      setBlockProperty(data, propMeta.key, propValue);
    }
  }

  const visibleTourSteps = tourSteps.filter((s) => s.type === "tour-component");
  const tourVisibleStepIndex = visibleTourSteps.findIndex((s) => s.id === tourStep.id);

  const flowsProperties = {
    id: tourStep.id,
    key: tourStep.key,
    workflowId: tourStep.workflowId,
    componentLibraryName: tourStep.componentLibraryName,
    tourVisibleStepCount: visibleTourSteps.length,
    tourVisibleStepIndex,
    isTourStepWaiting: canTourWaitEnd(tourStep.tourWait, userProperties),
    freeOrg,
  };
  const componentProps = {
    __flows: flowsProperties,
    ...data,
    continue: handleContinue,
    previous: !isFirstStep ? handlePrevious : undefined,
    cancel: handleCancel,
  };
  // Block data can't replace it, and it stays the first key
  componentProps.__flows = flowsProperties;
  return checkActionUrls(componentProps);
};
