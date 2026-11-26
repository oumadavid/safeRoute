import { registerSW } from 'virtual:pwa-register';
import { API_BASE_URL } from '@/config/backend';
import { readStoredToken } from '@/lib/session';
import { notificationsSupported } from '@/lib/notificationSupport';

// Request notification permission
export const requestNotificationPermission = async (): Promise<NotificationPermission> => {
  if (!notificationsSupported()) {
    console.log('This browser does not support notifications');
    return 'denied';
  }

  if (Notification.permission === 'granted') {
    return 'granted';
  }

  if (Notification.permission !== 'denied') {
    const permission = await Notification.requestPermission();
    return permission;
  }

  return Notification.permission;
};

// Show notification
export const showNotification = (title: string, options?: NotificationOptions) => {
  // Missing on iPhone Safari outside an installed app: do nothing rather than throw.
  if (!notificationsSupported()) return;
  if (Notification.permission === 'granted') {
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then((registration) => {
        registration.showNotification(title, {
          icon: '/pwa-192x192.png',
          badge: '/pwa-64x64.png',
          ...(options as NotificationOptions & { vibrate?: number[] }),
        } as NotificationOptions);
      });
    } else {
      new Notification(title, {
        icon: '/pwa-192x192.png',
        ...(options as NotificationOptions),
      });
    }
  }
};

// Subscribe to push notifications
export const subscribeToPushNotifications = async (): Promise<PushSubscription | null> => {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    console.log('Push notifications not supported');
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.ready;
    
    // Check if already subscribed
    let subscription = await registration.pushManager.getSubscription();
    
    if (!subscription) {
      // Fetch VAPID public key from backend
      try {
        const response = await fetch(`${API_BASE_URL}/push/vapid-public-key`);
        const { publicKey } = await response.json();
        const convertedVapidKey = urlBase64ToUint8Array(publicKey);
        
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: convertedVapidKey,
        });
      } catch (error) {
        console.error('Failed to get VAPID key:', error);
        return null;
      }
    }

    // Must be authenticated — no token means the user isn't logged in yet
    const token = readStoredToken();
    if (!token) return null;

    await fetch(`${API_BASE_URL}/push/subscribe`, {
      method: 'POST',
      body: JSON.stringify(subscription),
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
    });

    return subscription;
  } catch (error) {
    console.error('Failed to subscribe to push notifications:', error);
    return null;
  }
};

// Helper function to convert VAPID key
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

// Register service worker with update detection
const updateSW = registerSW({
  onNeedRefresh() {
    if (confirm('New content available. Reload to update?')) {
      updateSW(true);
    }
  },
  onOfflineReady() {
    console.log('App ready to work offline');
    showNotification('SafeRoute is ready to work offline!', {
      body: 'You can now use SafeRoute even without an internet connection.',
      tag: 'offline-ready',
    });
  },
  onRegistered(registration) {
    console.log('Service Worker registered:', registration);
  },
  onRegisterError(error) {
    console.error('Service Worker registration error:', error);
  },
});

// Install prompt - GLOBAL variable to persist across module
let deferredPrompt: any = null;

// Listen for beforeinstallprompt event
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  console.log('✅ PWA install prompt available');
  
  // Dispatch custom event to notify components
  window.dispatchEvent(new Event('pwa-install-available'));
});

// Check if app is already installed
export const isAppInstalled = (): boolean => {
  // Check if running as standalone PWA
  if (window.matchMedia('(display-mode: standalone)').matches) {
    return true;
  }
  
  // Check iOS
  if ((window.navigator as any).standalone === true) {
    return true;
  }
  
  return false;
};

// Check if install prompt is available
export const isInstallPromptAvailable = (): boolean => {
  return deferredPrompt !== null;
};

// Prompt install
export const promptInstall = async (): Promise<boolean> => {
  console.log('promptInstall called, deferredPrompt:', deferredPrompt);
  
  if (!deferredPrompt) {
    console.log('❌ Install prompt not available');
    
    // Check if already installed
    if (isAppInstalled()) {
      console.log('✅ App is already installed');
      return false;
    }
    
    // Provide manual instructions for different browsers
    const userAgent = navigator.userAgent.toLowerCase();
    if (userAgent.includes('safari') && !userAgent.includes('chrome')) {
      alert('To install on iOS:\n1. Tap the Share button\n2. Select "Add to Home Screen"');
    } else if (userAgent.includes('firefox')) {
      alert('To install on Firefox:\n1. Tap the menu (⋮)\n2. Select "Install"');
    } else {
      alert('To install:\n1. Open browser menu\n2. Look for "Install App" or "Add to Home Screen"');
    }
    
    return false;
  }

  try {
    // Show the install prompt
    await deferredPrompt.prompt();
    
    // Wait for user response
    const { outcome } = await deferredPrompt.userChoice;
    
    console.log(`User ${outcome} the install prompt`);
    
    // Clear the deferred prompt
    deferredPrompt = null;
    
    // Dispatch event to update UI
    window.dispatchEvent(new Event('pwa-install-dismissed'));
    
    return outcome === 'accepted';
  } catch (error) {
    console.error('Error showing install prompt:', error);
    deferredPrompt = null;
    return false;
  }
};

// Handle successful installation
window.addEventListener('appinstalled', () => {
  console.log('✅ PWA installed successfully');
  deferredPrompt = null;
  
  // Show success notification
  showNotification('SafeRoute Installed!', {
    body: 'You can now access SafeRoute from your home screen.',
    tag: 'app-installed',
  });
  
  // Dispatch event to update UI
  window.dispatchEvent(new Event('pwa-install-success'));
});
