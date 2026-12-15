import { useEffect, useState } from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';

const EVERY = 15 * 60 * 1000; // regular check while the app is open
const MIN_GAP = 60 * 1000; // focus/online checks at most once a minute

/**
 * Tells staff when a new version has been published and lets them switch to it.
 * It never reloads by itself, so nobody is interrupted in the middle of a sale.
 */
export function UpdatePrompt() {
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      let last = 0;
      const check = () => {
        if (!navigator.onLine || reg.installing || Date.now() - last < MIN_GAP) return;
        last = Date.now();
        reg.update().catch(() => { /* no connection: try again later */ });
      };
      setInterval(check, EVERY);
      window.addEventListener('focus', check);
      window.addEventListener('online', check);
    },
  });

  // A newer version found later shows the notice again even after "Later".
  useEffect(() => { if (needRefresh) setHidden(false); }, [needRefresh]);

  if (!needRefresh || hidden) return null;
  return (
    <div role="status" className="fixed bottom-4 right-4 z-50 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-teal-200 bg-white p-4 shadow-lg">
      <div className="flex gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700"><Sparkles size={18} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">A new version of Markosh is ready</p>
          <p className="mt-0.5 text-xs text-slate-500">Finish what you are doing, then press Update now. The app reloads in a second.</p>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn py-1.5" disabled={busy} onClick={() => { setBusy(true); updateServiceWorker(true); }}>
              <RefreshCw size={14} className={busy ? 'animate-spin' : ''} /> {busy ? 'Updating...' : 'Update now'}
            </button>
            <button type="button" className="btn-ghost py-1.5" onClick={() => setHidden(true)}>Later</button>
          </div>
        </div>
        <button type="button" className="h-fit text-slate-400 hover:text-slate-600" onClick={() => setHidden(true)} aria-label="Close"><X size={16} /></button>
      </div>
    </div>
  );
}
