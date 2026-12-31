import React from 'react';
import ReactDOM from 'react-dom/client';
import { LazyMotion, domMax, MotionConfig } from 'motion/react';
import App from './App.jsx';
import { ErrorBoundary } from './components/ui/ErrorBoundary.jsx';
import { ThemeProvider, BackendProvider, AuthProvider } from './context';
import { reloadOnceForRecovery } from './utils/chunkRecovery';
import './index.css';

window.addEventListener('vite:preloadError', (event) => {
  if (reloadOnceForRecovery('sesi_chunk_reload_at')) {
    event.preventDefault();
  }
});

if ('serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) {
      reloadOnceForRecovery('sesi_sw_reload_at');
    }
  });

  window.addEventListener('load', () => {
    setTimeout(() => {
      navigator.serviceWorker.getRegistrations().then((registrations) => {
        for (const reg of registrations) {
          reg.update().catch(() => {});
        }
      });
    }, 3000);
  }, { once: true });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <ThemeProvider>
        <BackendProvider>
          <AuthProvider>
            <LazyMotion features={domMax} strict>
              <MotionConfig reducedMotion="user">
                <App />
              </MotionConfig>
            </LazyMotion>
          </AuthProvider>
        </BackendProvider>
      </ThemeProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
