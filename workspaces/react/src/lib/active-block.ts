import {
  catchBlockError,
  createComponentProps,
  type SetStateMemory,
  type ActiveBlock,
  type Block,
  createActiveBlockProxy,
  createTourComponentProps,
  type UserProperties,
  createSurveyComponentProps,
  omitReactReservedProps,
} from "@flows/shared";
import { type RemoveBlock, type UpdateBlock, type RunningTour } from "../flows-context";
import { api } from "./api";

const getSetStateMemory = (updateBlock: UpdateBlock): SetStateMemory => {
  return async ({ blockId, key, value }) => {
    updateBlock(blockId, (b) => ({
      ...b,
      propertyMeta: b.propertyMeta?.map((sp) => {
        if (sp.type === "state-memory" && sp.key === key) return { ...sp, value };
        return sp;
      }),
    }));

    await api.sendEvent({
      name: "set-state-memory",
      blockId,
      propertyKey: key,
      properties: { value },
    });
  };
};

export const isBlock = (item: Block | RunningTour): item is Block => !("currentBlockIndex" in item);

export const itemToActiveBlock = (
  item: Block | RunningTour,
  {
    removeBlock,
    updateBlock,
    userProperties,
    freeOrg,
  }: {
    removeBlock: RemoveBlock;
    updateBlock: UpdateBlock;
    userProperties: UserProperties;
    freeOrg: boolean;
  },
): ActiveBlock | [] =>
  catchBlockError(
    isBlock(item) ? item.id : item.block.id,
    (): ActiveBlock | [] => {
      if (isBlock(item) && item.type === "component")
        return blockToActiveBlock({
          block: item,
          removeBlock,
          updateBlock,
          userProperties,
          freeOrg,
        });
      if (isBlock(item) && item.type === "survey")
        return surveyBlockToActiveBlock({
          block: item,
          removeBlock,
          updateBlock,
          userProperties,
          freeOrg,
        });
      if (!isBlock(item)) return tourBlockToActiveBlock({ tour: item, userProperties, freeOrg });
      return [];
    },
    [],
  );

export const blockToActiveBlock = ({
  block,
  removeBlock,
  updateBlock,
  userProperties,
  freeOrg,
}: {
  block: Block;
  removeBlock: RemoveBlock;
  updateBlock: UpdateBlock;
  userProperties: UserProperties;
  freeOrg: boolean;
}): ActiveBlock | [] => {
  if (block.type !== "component") return [];
  if (!block.componentType) return [];

  const setStateMemory = getSetStateMemory(updateBlock);

  const props = createComponentProps({
    block,
    userProperties,
    removeBlock,
    exitNodeCb: ({ key, blockId }) =>
      api.sendEvent({ name: "transition", blockId, propertyKey: key }),
    setStateMemory,
    freeOrg,
  });

  const activeBlock: ActiveBlock = {
    id: block.id,
    type: block.type,
    component: block.componentType,
    props: omitReactReservedProps(props),
  };

  return createActiveBlockProxy(activeBlock, api.sendActivate);
};

export const tourBlockToActiveBlock = ({
  tour,
  userProperties,
  freeOrg,
}: {
  tour: RunningTour;
  userProperties: UserProperties;
  freeOrg: boolean;
}): ActiveBlock | [] => {
  const activeStep = tour.activeStep;
  if (!activeStep?.componentType) return [];

  const props = createTourComponentProps({
    tourSteps: tour.block.tourBlocks ?? [],
    tourStep: activeStep,
    currentIndex: tour.currentBlockIndex,
    freeOrg,
    userProperties,
    handleCancel: tour.cancel,
    handleContinue: tour.continue,
    handlePrevious: tour.previous,
  });

  const activeBlock: ActiveBlock = {
    id: activeStep.id,
    tourBlockId: tour.block.id,
    type: "tour-component",
    component: activeStep.componentType,
    props: omitReactReservedProps(props),
  };

  return createActiveBlockProxy(activeBlock, api.sendActivate);
};

export const surveyBlockToActiveBlock = ({
  block,
  userProperties,
  freeOrg,
  removeBlock,
  updateBlock,
}: {
  block: Block;
  userProperties: UserProperties;
  freeOrg: boolean;
  updateBlock: UpdateBlock;
  removeBlock: RemoveBlock;
}): ActiveBlock | [] => {
  if (block.type !== "survey") return [];
  if (!block.componentType) return [];

  const setStateMemory = getSetStateMemory(updateBlock);

  const props = createSurveyComponentProps({
    block,
    userProperties,
    freeOrg,
    removeBlock,
    exitNodeCb: ({ key, blockId }) =>
      api.sendEvent({ name: "transition", blockId, propertyKey: key }),
    setStateMemory,
    submitSurvey: api.postSurvey,
  });

  if (!props) return [];

  const activeBlock: ActiveBlock = {
    id: block.id,
    type: "survey",
    component: block.componentType,
    props: omitReactReservedProps(props),
  };

  return createActiveBlockProxy(activeBlock, api.sendActivate);
};
