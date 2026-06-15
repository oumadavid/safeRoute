import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Register service worker and set up push notifications
if ('serviceWorker' in navigator) {
  import('./registerServiceWorker').then(({ requestNotificationPermission, subscribeToPushNotifications }) => {
    setTimeout(async () => {
      const permission = await requestNotificationPermission();
      if (permission === 'granted') {
        // subscribeToPushNotifications returns null silently if user isn't logged in yet
        subscribeToPushNotifications();
      }
    }, 3000);
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);