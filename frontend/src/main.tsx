import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Get root element
const rootElement = document.getElementById('root')!;

// Ensure root has proper styling immediately
rootElement.style.minHeight = '100vh';
rootElement.style.width = '100%';

// Render app immediately
createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Register service worker for PWA (after app renders)
if ('serviceWorker' in navigator) {
  // Don't block initial render
  setTimeout(() => {
    import('./registerServiceWorker').then(({ requestNotificationPermission }) => {
      // Request notification permission after app loads
      setTimeout(() => {
        requestNotificationPermission();
      }, 5000); // Wait 5 seconds after splash
    });
  }, 100);
}