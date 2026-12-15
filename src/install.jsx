import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';

// The browser fires `beforeinstallprompt` once, early. Catch it at module load so it is not missed.
let deferredPrompt = null;
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  notify();
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  localStorage.setItem('app-installed', '1');
  notify();
});

export function useInstall() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((t) => t + 1);
    listeners.add(fn);
    return () => listeners.delete(fn);
  }, []);

  const installed = isStandalone();

  const install = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      notify();
      return;
    }
    const ua = navigator.userAgent;
    let how = 'Open this site in Google Chrome or Microsoft Edge, then click the install icon at the right end of the address bar (or Menu → "Install Markosh Super Mart").';
    if (/iPhone|iPad|iPod/.test(ua)) how = 'In Safari, tap the Share button, then "Add to Home Screen".';
    else if (/Android/.test(ua)) how = 'Open the browser menu (⋮) and tap "Install app" or "Add to Home screen".';
    else if (localStorage.getItem('app-installed')) how = 'The app is already installed on this computer. Open it from your Start menu or desktop shortcut.';
    alert(how);
  };

  return { installed, canPrompt: !!deferredPrompt, install };
}

export function InstallButton({ className = 'btn-ghost', label = 'Install app' }) {
  const { installed, install } = useInstall();
  if (installed) return null;
  return (
    <button type="button" className={className} onClick={install} title="Install as a desktop app">
      <Download size={14} /> <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
