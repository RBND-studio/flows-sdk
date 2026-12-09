import { createContext, useContext } from "react";
import { type Block, type TourStep, type UserProperties } from "@flows/shared";
import { type SurveyComponents, type Components, type TourComponents } from "./types";

export interface RunningTour {
  block: Block;
  currentBlockIndex: number;
  activeStep?: TourStep;
  previous: () => void;
  continue: () => void;
  cancel: () => void;
}

export type RemoveBlock = (blockId: string) => void;
export type UpdateBlock = (blockId: string, updateFn: (block: Block) => Block) => void;

export interface IFlowsContext {
  blocks: Block[] | null;
  freeOrg: boolean;
  userProperties: UserProperties;
  components: Components;
  tourComponents: TourComponents;
  surveyComponents: SurveyComponents;
  runningTours: RunningTour[];
  runningSurveyBlockStateIds: string[];
  removeBlock: RemoveBlock;
  updateBlock: UpdateBlock;
  /**
   * `allowedLinkDomains` as a string, so the props with checked URLs are rebuilt when it changes
   */
  allowedLinkDomainsKey: string;
}

// eslint-disable-next-line -- necessary for noop
const noop = () => {};

export const FlowsContext = createContext<IFlowsContext>({
  blocks: [],
  freeOrg: false,
  components: {},
  tourComponents: {},
  surveyComponents: {},
  runningTours: [],
  runningSurveyBlockStateIds: [],
  userProperties: {},
  removeBlock: noop,
  updateBlock: noop,
  allowedLinkDomainsKey: "",
});

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- ignore
export const useFlowsContext = () => useContext(FlowsContext);
