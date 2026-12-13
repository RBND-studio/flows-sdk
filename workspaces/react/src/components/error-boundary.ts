import { log } from "@flows/shared";
import { Component, type ReactNode } from "react";

interface Props {
  fallback?: ReactNode;
  children: ReactNode;
  /**
   * Renders the children again after an error when it changes, like the step of a tour
   */
  resetKey?: unknown;
}

interface State {
  hasError: boolean;
  resetKey?: unknown;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, resetKey: props.resetKey };
  }

  static getDerivedStateFromError(_error: unknown): Partial<State> {
    return { hasError: true };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey === state.resetKey ? null : { hasError: false, resetKey: props.resetKey };
  }

  componentDidCatch(error: unknown, info: unknown): void {
    log.error("ErrorBoundary caught an error:", error, info);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      // React 17 throws when render returns undefined
      return this.props.fallback ?? null;
    }

    return this.props.children;
  }
}
