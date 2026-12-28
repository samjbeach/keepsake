import { useEffect } from 'react';
import { toast } from 'sonner';

export function PwaBootstrap() {
  useEffect(() => {
    // Ask Chrome not to evict this device's wishlist under storage pressure.
    // Installed PWAs on Android are normally granted this without a prompt.
    void navigator.storage?.persist?.().catch(() => {});
    if (!window.isSecureContext || !('serviceWorker' in navigator)) return;
    let registration: ServiceWorkerRegistration | undefined;
    const hadController = !!navigator.serviceWorker.controller;
    const update = () => {
      if (document.visibilityState === 'visible') void registration?.update().catch(() => {});
    };
    const updated = () => {
      if (!hadController) return; // First install, nothing to refresh.
      toast('A new version of Keepsake is ready.', { duration: Infinity, action: { label: 'Reload', onClick: () => location.reload() } });
    };
    void navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' })
      .then(value => { registration = value; })
      .catch(error => { console.warn('Keepsake offline support is unavailable.', error); });
    navigator.serviceWorker.addEventListener('controllerchange', updated);
    document.addEventListener('visibilitychange', update);
    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', updated);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return null;
}
