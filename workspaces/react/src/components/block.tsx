import { useEffect, type FC } from "react";
import {
  type ActiveBlock,
  getBlockComponent,
  logMissingComponentError,
  warnIfComponentsIgnoreContentOptions,
} from "@flows/shared";
import { useFlowsContext } from "../flows-context";
import { ErrorBoundary } from "./error-boundary";

interface Props {
  block: ActiveBlock;
}

/**
 * Renders a single `ActiveBlock` using the matching component from `components`, `tourComponents`, or `surveyComponents` registered in `FlowsProvider`.
 *
 * `ActiveBlock` can be obtained from `useCurrentFloatingBlocks` or `useCurrentSlotBlocks`.
 *
 * Useful for advanced block rendering implementations.
 */
export const Block: FC<Props> = ({ block }) => {
  const { components, tourComponents, surveyComponents } = useFlowsContext();

  const Component = (() => {
    if (block.type === "component") return getBlockComponent(components, block.component);
    if (block.type === "tour-component") return getBlockComponent(tourComponents, block.component);
    if (block.type === "survey") return getBlockComponent(surveyComponents, block.component);
    return undefined;
  })();

  // Log error if component is missing
  useEffect(() => {
    if (!Component) logMissingComponentError({ component: block.component, type: block.type });
    else warnIfComponentsIgnoreContentOptions(block.component, "@flows/react-components");
  }, [Component, block.component, block.type]);

  if (!Component) return null;
  // Errors of one block, for example from data that doesn't match its component, stay in that block.
  // Not keyed by the step: the parent keys tours so the component stays mounted between steps.
  return (
    <ErrorBoundary resetKey={block.id} fallback={null}>
      {/* oxlint-disable-next-line react/static-components - looks up a registered component, doesn't create one */}
      <Component {...block.props} />
    </ErrorBoundary>
  );
};
