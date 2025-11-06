import React, { useState, useEffect } from 'react';
import { Download, Check, Smartphone } from 'lucide-react';
import { promptInstall, isAppInstalled, isInstallPromptAvailable } from '../registerServiceWorker';

interface InstallButtonProps {
  variant?: 'primary' | 'secondary' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
}

const InstallButton: React.FC<InstallButtonProps> = ({ 
  variant = 'primary', 
  size = 'md',
  fullWidth = false 
}) => {
  const [installed, setInstalled] = useState(false);
  const [canInstall, setCanInstall] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);

  useEffect(() => {
    // Check if already installed
    setInstalled(isAppInstalled());
    
    // Check if install is available
    setCanInstall(isInstallPromptAvailable());

    // Listen for events
    const handleInstallAvailable = () => {
      setCanInstall(true);
    };

    const handleInstallSuccess = () => {
      setInstalled(true);
      setCanInstall(false);
    };

    window.addEventListener('pwa-install-available', handleInstallAvailable);
    window.addEventListener('pwa-install-success', handleInstallSuccess);

    return () => {
      window.removeEventListener('pwa-install-available', handleInstallAvailable);
      window.removeEventListener('pwa-install-success', handleInstallSuccess);
    };
  }, []);

  const handleInstall = async () => {
    setIsInstalling(true);
    try {
      const accepted = await promptInstall();
      if (accepted) {
        setInstalled(true);
        setCanInstall(false);
      }
    } catch (error) {
      console.error('Install error:', error);
    } finally {
      setIsInstalling(false);
    }
  };

  // If already installed, show success state
  if (installed) {
    return (
      <button
        disabled
        className={`flex items-center justify-center gap-2 ${
          fullWidth ? 'w-full' : ''
        } ${
          size === 'sm' ? 'px-3 py-1.5 text-sm' :
          size === 'lg' ? 'px-6 py-3 text-lg' :
          'px-4 py-2'
        } bg-green-100 text-green-700 rounded-md font-medium cursor-not-allowed`}
      >
        <Check size={size === 'sm' ? 16 : size === 'lg' ? 24 : 20} />
        App Installed
      </button>
    );
  }

  // If can't install (not available yet or not supported)
  if (!canInstall) {
    return (
      <button
        disabled
        className={`flex items-center justify-center gap-2 ${
          fullWidth ? 'w-full' : ''
        } ${
          size === 'sm' ? 'px-3 py-1.5 text-sm' :
          size === 'lg' ? 'px-6 py-3 text-lg' :
          'px-4 py-2'
        } bg-gray-100 text-gray-500 rounded-md font-medium cursor-not-allowed`}
      >
        <Smartphone size={size === 'sm' ? 16 : size === 'lg' ? 24 : 20} />
        Install Not Available
      </button>
    );
  }

  // Show install button
  const variantClasses = {
    primary: 'bg-blue-600 hover:bg-blue-700 text-white',
    secondary: 'bg-gray-600 hover:bg-gray-700 text-white',
    outline: 'border-2 border-blue-600 text-blue-600 hover:bg-blue-50'
  };

  return (
    <button
      onClick={handleInstall}
      disabled={isInstalling}
      className={`flex items-center justify-center gap-2 ${
        fullWidth ? 'w-full' : ''
      } ${
        size === 'sm' ? 'px-3 py-1.5 text-sm' :
        size === 'lg' ? 'px-6 py-3 text-lg' :
        'px-4 py-2'
      } ${variantClasses[variant]} rounded-md font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg`}
    >
      {isInstalling ? (
        <>
          <div className="animate-spin rounded-full h-5 w-5 border-2 border-white border-t-transparent" />
          Installing...
        </>
      ) : (
        <>
          <Download size={size === 'sm' ? 16 : size === 'lg' ? 24 : 20} />
          Install App
        </>
      )}
    </button>
  );
};

export default InstallButton;