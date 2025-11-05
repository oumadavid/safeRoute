import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Register service worker for PWA
if ('serviceWorker' in navigator) {
  import('./registerServiceWorker').then(({ requestNotificationPermission }) => {
    // Request notification permission after app loads
    setTimeout(() => {
      requestNotificationPermission();
    }, 3000); // Wait 3 seconds before asking for permission
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);