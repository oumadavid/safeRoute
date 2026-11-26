import React from 'react';

type Props = { children: React.ReactNode };
type State = { failed: boolean };

/**
 * Last line of defence: if a page throws while rendering or in an effect, React would otherwise
 * remove the whole app and leave a blank white screen (what iPhone users saw). Show a way out instead.
 * In an emergency the user must still be able to call for help, so 999 and 112 are always shown.
 */
class AppErrorBoundary extends React.Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('SafeRoute crashed:', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: '#ffffff', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
        <div style={{ maxWidth: 360, textAlign: 'center', color: '#111827' }}>
          <h1 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>Something went wrong</h1>
          <p style={{ fontSize: 14, color: '#4b5563', marginBottom: 16 }}>
            SafeRoute hit a problem on this device. Reload to try again.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{ width: '100%', height: 44, borderRadius: 12, border: 'none', background: '#3B82F6', color: '#ffffff', fontSize: 15, fontWeight: 700, marginBottom: 12 }}
          >
            Reload
          </button>
          <p style={{ fontSize: 14, color: '#b91c1c', fontWeight: 600 }}>
            In an emergency call <a href="tel:999" style={{ color: '#b91c1c' }}>999</a> or <a href="tel:112" style={{ color: '#b91c1c' }}>112</a>.
          </p>
        </div>
      </div>
    );
  }
}

export default AppErrorBoundary;
