import { Component, type ErrorInfo, type ReactNode } from 'react';
import {
  attemptModuleRecoveryReload,
  clearModuleCachesBestEffort,
  isModuleLoadError,
} from '../utils/moduleLoadRecovery';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
  componentStack: string;
  recovering: boolean;
}

/**
 * Removes service workers and Cache Storage so a stale/broken cached bundle
 * cannot keep being served. Optionally wipes localStorage (library, history).
 */
async function repairApp(options: { clearSavedData: boolean }) {
  await clearModuleCachesBestEffort();
  try {
    sessionStorage.clear();
    if (options.clearSavedData) localStorage.clear();
  } catch {
    // Ignore (Safari can throw when storage is blocked)
  }
  window.location.reload();
}

const buttonStyle = {
  padding: '10px 16px',
  borderRadius: 999,
  border: '1px solid rgba(255,255,255,0.25)',
  background: 'rgba(255,255,255,0.1)',
  color: '#fff',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
} as const;

export default class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null, componentStack: '', recovering: false };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.setState({ componentStack: info.componentStack ?? '' });
    if (isModuleLoadError(error)) {
      void attemptModuleRecoveryReload().then((reloading) => {
        if (reloading) {
          this.setState({ recovering: true });
        }
      });
    }
    console.error('[ErrorBoundary] UI crash:', error, info.componentStack);
  }

  render() {
    const { error, componentStack, recovering } = this.state;
    if (!error) return this.props.children;
    if (recovering) {
      return (
        <div
          role="status"
          style={{
            minHeight: '100vh',
            background: '#000',
            color: 'rgba(255,255,255,0.75)',
            display: 'grid',
            placeItems: 'center',
            fontFamily: '-apple-system, BlinkMacSystemFont, system-ui, sans-serif',
            fontSize: 14,
          }}
        >
          Refreshing application…
        </div>
      );
    }

    // Inline styles on purpose: Tailwind may be the very thing that failed to load.
    return (
      <div
        style={{
          minHeight: '100vh',
          background: '#000',
          color: '#fff',
          padding: 24,
          fontFamily: '-apple-system, BlinkMacSystemFont, system-ui, sans-serif',
        }}
      >
        <h2 style={{ fontSize: 20, fontWeight: 700, margin: '0 0 8px' }}>
          Something went wrong
        </h2>
        <p style={{ opacity: 0.7, fontSize: 13, margin: '0 0 16px' }}>
          The app hit an unexpected error. The details below show exactly where.
        </p>
        <pre
          style={{
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            fontSize: 11,
            lineHeight: 1.45,
            background: 'rgba(255,255,255,0.06)',
            padding: 12,
            borderRadius: 12,
            maxHeight: '45vh',
            overflow: 'auto',
          }}
        >
          {`${error.name || 'Error'}: ${error.message || 'No error message was provided.'}`}
          {error.stack ? `\n\n${error.stack}` : ''}
          {componentStack ? `\n\nComponent stack:${componentStack}` : ''}
        </pre>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
          <button type="button" style={buttonStyle} onClick={() => window.location.reload()}>
            Reload
          </button>
          <button
            type="button"
            style={buttonStyle}
            onClick={() => void repairApp({ clearSavedData: false })}
          >
            Clear cache &amp; reload
          </button>
          <button
            type="button"
            style={buttonStyle}
            onClick={() => void repairApp({ clearSavedData: true })}
          >
            Reset saved data &amp; reload
          </button>
        </div>
      </div>
    );
  }
}
