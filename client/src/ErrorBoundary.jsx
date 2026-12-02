import { Component } from 'react';

// Catches render-time crashes in the chat UI so the user sees a fallback
// instead of a blank screen. The error is still logged for debugging.
export default class ErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('Render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="splash">
          <div className="error-fallback">
            <p>Something went wrong</p>
            <button className="primary" onClick={() => window.location.reload()}>
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
