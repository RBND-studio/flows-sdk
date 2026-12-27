import type { SdkPages } from "./parity";

/** A difference between the JavaScript and React components that we know about and accept for now. */
export interface KnownDifference {
  reason: string;
  /** State that shows it, used to check that the difference still exists */
  state: string;
  /** When to align the pages: before every comparison, or once after a step of `state` */
  when: "always" | "in the state" | `after "${string}"`;
  /** Removes this one difference from the pages, so everything else is still compared */
  align: (pages: SdkPages) => Promise<void>;
}

export const KNOWN_DIFFERENCES: KnownDifference[] = [];
