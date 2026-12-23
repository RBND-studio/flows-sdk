import type { ModalPosition, ModalSize } from "../types";

const MODAL_POSITIONS: readonly string[] = [
  "center",
  "top",
  "bottom",
  "left",
  "right",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
] satisfies readonly ModalPosition[];
const MODAL_SIZES: readonly string[] = ["small", "medium", "auto"] satisfies readonly ModalSize[];

// The values end up in class names, a value with spaces would add classes of the page to the modal

/**
 * Returns `position` if it's a known modal position, otherwise `"center"`.
 */
export const getModalPosition = (position: unknown): ModalPosition =>
  typeof position === "string" && MODAL_POSITIONS.includes(position)
    ? (position as ModalPosition)
    : "center";

/**
 * Returns `size` if it's a known modal size, otherwise `"small"`.
 */
export const getModalSize = (size: unknown): ModalSize =>
  typeof size === "string" && MODAL_SIZES.includes(size) ? (size as ModalSize) : "small";
