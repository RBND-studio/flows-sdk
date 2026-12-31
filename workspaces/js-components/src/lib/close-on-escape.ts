import { type ClosableComponent, closeOnEscape } from "@flows/shared";
import type { ReactiveControllerHost } from "lit";

/** Closes the component with Escape while its element is in the page. */
export const addCloseOnEscape = (
  host: ReactiveControllerHost,
  component: ClosableComponent,
): void => {
  let cleanup: (() => void) | undefined;
  host.addController({
    hostConnected: () => {
      cleanup = closeOnEscape(component);
    },
    hostDisconnected: () => {
      cleanup?.();
    },
  });
};
