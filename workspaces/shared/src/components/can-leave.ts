import type { Action } from "../types";

interface Exits {
  /** Block data can have a string here. */
  close: unknown;
  buttons: (Action | undefined)[];
  /** The tour step continues without a button. Only for components that leave its target usable. */
  isStepWaiting?: boolean;
}

/** SDKs without `isExit` don't tell more than that there is an action. */
const isExit = (button: Action | undefined): boolean =>
  typeof button?.callAction === "function" && button.isExit !== false;

/**
 * Whether the user has a way to leave a modal or tooltip. Without one, its overlay doesn't block the
 * page, and Escape goes to the component below.
 */
export const canLeave = ({ close, buttons, isStepWaiting = false }: Exits): boolean =>
  typeof close === "function" || isStepWaiting || buttons.some(isExit);
