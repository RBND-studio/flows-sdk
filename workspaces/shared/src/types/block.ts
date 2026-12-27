import { type StateMemoryTrigger } from "./components";
import type { ApiSurvey } from "./api-survey";

export type TourWaitInteraction =
  | "navigation"
  | "click"
  | "delay"
  | "dom-element"
  | "not-dom-element";
export interface TourWait {
  interaction?: TourWaitInteraction | null;
  element?: string | null;
  page?: { operator: string; value: string[] } | null;
  ms?: number | null;
}

type PropertyMetaType = "state-memory" | "block-state" | "action";
interface PropertyMetaTemplate<T extends PropertyMetaType> {
  key: string;
  type: T;
}
type StateMemoryPropertyMeta = PropertyMetaTemplate<"state-memory"> & {
  value: boolean;
  triggers?: StateMemoryTrigger[] | null;
};
type BlockStatePropertyMeta = PropertyMetaTemplate<"block-state"> & {
  value: Block;
};
interface ActionPropertyMeta extends PropertyMetaTemplate<"action"> {
  value: {
    label: string;
    exitNode?: string;
    url?: string;
    openInNew?: boolean;
  };
}
export type PropertyMeta = ActionPropertyMeta | BlockStatePropertyMeta | StateMemoryPropertyMeta;

export type TourTriggerType = "navigation" | "click" | "dom-element" | "not-dom-element";
export interface TourTriggerExpression {
  type: TourTriggerType;
  value?: string | null;
  values?: string[] | null;
  operator?: string | null;
}

export interface TourTrigger {
  $and?: TourTriggerExpression[];
}

export type BlockType = "component" | "tour" | "survey";
export type TourStepType = "tour-component" | "wait";

export interface Block {
  id: string;
  /**
   * Missing or `null` if the block doesn't have a state, e.g. when it's watched through block-state property
   */
  blockStateId?: string | null;
  workflowId: string;
  componentLibraryName?: string | null;
  key?: string | null;
  type: BlockType;
  componentType?: string | null;
  data: Record<string, unknown>;
  propertyMeta?: PropertyMeta[];
  exitNodes: string[];

  slottable: boolean;
  slotId?: string | null;
  slotIndex?: number | null;

  page_targeting_operator?: string | null;
  page_targeting_values?: string[] | null;

  tour_trigger?: TourTrigger | null;
  tourBlocks?: TourStep[];
  currentTourIndex?: number | null;
  tourSessionEndAction?: string | null;

  survey?: ApiSurvey | null;
}

export interface TourStep {
  id: string;
  workflowId: string;
  componentLibraryName?: string | null;
  key?: string | null;
  type: TourStepType;
  componentType?: string | null;
  data: Record<string, unknown>;
  propertyMeta?: PropertyMeta[];

  slottable: boolean;
  slotId?: string | null;
  slotIndex?: number | null;

  page_targeting_operator?: string | null;
  page_targeting_values?: string[] | null;

  tourWait?: TourWait | null;
}

export interface BlockUpdatesPayload {
  exitedBlockIds: string[];
  updatedBlocks: Block[];
}
