import { mapValues } from "es-toolkit";
import { template } from "../template";
import { isHtmlProperty } from "../html-properties";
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

  const processData = (value: unknown, path: string): unknown => {
    if (typeof value === "string") {
      return template(value, userProperties, {
        html: isHtmlProperty(tourStep.componentType, path),
      });
    }
    if (Array.isArray(value)) {
      return value.map((item: unknown) => {
        if (item && typeof item === "object") {
          return mapValues(item as Record<string, unknown>, (v, key) =>
            processData(v, `${path}.${key}`),
          );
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

      if (propMeta.value.exitNode) {
        // eslint-disable-next-line @typescript-eslint/require-await -- needed for the callAction to return Promise
        propValue.callAction = async () => {
          if (propMeta.value.exitNode === "continue") handleContinue();
          if (propMeta.value.exitNode === "previous") handlePrevious();
          if (propMeta.value.exitNode === "cancel") handleCancel();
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
