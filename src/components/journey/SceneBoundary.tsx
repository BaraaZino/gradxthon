import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  onFail: () => void;
}

/** If the device can't run the 3D world, the page carries on without it. */
export class SceneBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onFail();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
