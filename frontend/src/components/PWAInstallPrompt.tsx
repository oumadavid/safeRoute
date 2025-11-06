import React, { useState, useEffect } from 'react';
import { X, Download, Check } from 'lucide-react';
import { promptInstall, isAppInstalled, isInstallPromptAvailable } from '../registerServiceWorker';

const PWAInstallPrompt: React.FC = () => {
  const [showPrompt, setShowPrompt] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [canInstall, setCanInstall] = useState(false);

  useEffect(() => {
    // Check if already installed
    if (isAppInstalled()) {
      setIsInstalled(true);
      setShowPrompt(false);
      console.log('✅ App is already installed');
      return;
    }

    // Check if user has dismissed the prompt before
    const dismissed = localStorage.getItem('pwa-install-dismissed');
    if (dismissed) {
      const dismissedTime = parseInt(dismissed);
      const daysSinceDismissed = (Date.now() - dismissedTime) / (1000 * 60 * 60 * 24);
      
      // Show again after 7 days
      if (daysSinceDismissed < 7) {
        console.log('Install prompt was dismissed recently');
        return;
      }
    }

    // Check if install prompt is available
    const checkInstallAvailability = () => {
      if (isInstallPromptAvailable()) {
        setCanInstall(true);
        // Show prompt after 30 seconds
        setTimeout(() => {
          setShowPrompt(true);
        }, 30000);
      }
    };

    // Check immediately
    checkInstallAvailability();

    // Listen for install prompt availability
    const handleInstallAvailable = () => {
      console.log('Install prompt became available');
      setCanInstall(true);
      setTimeout(() => {
        setShowPrompt(true);
      }, 30000);
    };

    // Listen for install success
    const handleInstallSuccess = () => {
      console.log('App was installed');
      setIsInstalled(true);
      setShowPrompt(false);
      setCanInstall(false);
    };

    // Listen for install dismissal
    const handleInstallDismissed = () => {
      console.log('Install prompt was dismissed');
      setShowPrompt(false);
      setCanInstall(false);
    };

    window.addEventListener('pwa-install-available', handleInstallAvailable);
    window.addEventListener('pwa-install-success', handleInstallSuccess);
    window.addEventListener('pwa-install-dismissed', handleInstallDismissed);

    return () => {
      window.removeEventListener('pwa-install-available', handleInstallAvailable);
      window.removeEventListener('pwa-install-success', handleInstallSuccess);
      window.removeEventListener('pwa-install-dismissed', handleInstallDismissed);
    };
  }, []);

  const handleInstall = async () => {
    console.log('Install button clicked');
    const accepted = await promptInstall();
    
    if (accepted) {
      setShowPrompt(false);
      setIsInstalled(true);
      setCanInstall(false);
    } else {
      // User cancelled or error occurred
      setShowPrompt(false);
    }
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    localStorage.setItem('pwa-install-dismissed', Date.now().toString());
  };

  // Don't show if installed or can't install
  if (isInstalled || !showPrompt || !canInstall) {
    return null;
  }

  return (
    <div className="fixed bottom-4 left-4 right-4 md:left-auto md:right-4 md:max-w-md z-50 animate-slide-up">
      <div className="bg-white rounded-lg shadow-2xl border border-blue-100 p-4">
        <button
          onClick={handleDismiss}
          className="absolute top-2 right-2 text-gray-400 hover:text-gray-600 transition"
          aria-label="Close"
        >
          <X size={20} />
        </button>
        
        <div className="flex items-start space-x-4">
          <div className="flex-shrink-0 bg-blue-100 rounded-full p-3">
            <Download className="text-blue-600" size={24} />
          </div>
          
          <div className="flex-1">
            <h3 className="font-semibold text-gray-900 mb-1">
              Install SafeRoute
            </h3>
            <p className="text-sm text-gray-600 mb-3">
              Install our app for quick access, offline support, and instant safety alerts!
            </p>
            
            <div className="flex space-x-2">
              <button
                onClick={handleInstall}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md font-medium transition text-sm flex items-center justify-center gap-2"
              >
                <Download size={16} />
                Install Now
              </button>
              <button
                onClick={handleDismiss}
                className="px-4 py-2 text-gray-600 hover:text-gray-800 transition text-sm"
              >
                Not Now
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PWAInstallPrompt;