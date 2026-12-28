import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error) {
    console.error('Nexora fin-calculator render error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            backgroundColor: '#080C0A',
            color: '#F5F7F5',
            fontFamily: 'Manrope, system-ui, sans-serif',
            textAlign: 'center',
          }}
        >
          <h1 style={{ fontSize: '20px', fontWeight: 700, marginBottom: '8px' }}>
            Unable to load Nexora fin-calculator
          </h1>
          <p style={{ fontSize: '14px', color: '#98A69E', maxWidth: '420px', marginBottom: '20px' }}>
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              backgroundColor: '#00C982',
              color: '#080C0A',
              border: 'none',
              borderRadius: '8px',
              padding: '10px 20px',
              fontSize: '14px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Reload page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Service worker registration failed silently
      });
    });
  } else {
    // Ensure stale production service workers do not intercept dev module requests
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((reg) => {
        void reg.unregister();
      });
    }).catch(() => {});
  }
}

// Recover once if a cached HTML page ever references an outdated hashed chunk
window.addEventListener('vite:preloadError', () => {
  try {
    const key = 'nexora_chunk_reload_once';
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, '1');
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
});

// Prevent aborted/canceled background fetches from surfacing as uncaught promise rejections
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason as { name?: string } | null | undefined;
  if (reason && (reason.name === 'AbortError' || reason.name === 'NexoraCancelError')) {
    event.preventDefault();
  }
});

// Guarded Firebase Performance Monitoring (production non-preview hosts only)
if (typeof window !== 'undefined' && import.meta.env.PROD) {
  const host = window.location.hostname;
  const isLocalOrPreview =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.endsWith('.local') ||
    host.startsWith('ais-dev-') ||
    host.startsWith('ais-pre-');

  if (!isLocalOrPreview) {
    void (async () => {
      try {
        const [{ app, firebaseConfig }, { getPerformance }] = await Promise.all([
          import('./lib/firebase'),
          import('firebase/performance'),
        ]);
        if (firebaseConfig.appId && firebaseConfig.projectId) {
          getPerformance(app);
        }
      } catch {
        // Ignore blocked or unsupported Performance Monitoring environments
      }
    })();
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
