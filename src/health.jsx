import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

const base = import.meta.env.VITE_API_URL || '/api';
const viaProxy = !import.meta.env.VITE_API_URL;

// What each failure means and what to do about it, in plain words.
const problems = {
  frontend: {
    title: 'The Markosh app server is not running',
    what: 'This window opened from its saved copy, but the local app server (port 5173) is not answering, so nothing can be loaded or saved.',
    fix: 'Double-click "Start Markosh" on the desktop, then press Check again. Restarting the computer also starts it.',
  },
  backend: {
    title: 'The Markosh backend (Laravel) is not running',
    what: 'The app is open, but the backend server on port 8000 is not answering, so you cannot sign in, load products or save changes.',
    fix: 'Double-click "Start Markosh" on the desktop, then press Check again. Details are in the logs folder inside the markosh folder (backend.err.log).',
  },
  database: {
    title: 'The database (MySQL in XAMPP) is not running',
    what: 'The backend is running but cannot reach MySQL on port 3306, so no data can be read or saved.',
    fix: 'Open the XAMPP Control Panel and click Start next to MySQL, or double-click "Start Markosh" on the desktop. Then press Check again.',
  },
  unknown: {
    title: 'The Markosh backend returned an error',
    what: 'The server answered, but not with what the app expected.',
    fix: 'Double-click "Start Markosh" on the desktop. If it keeps happening, check backend.err.log in the logs folder inside the markosh folder.',
  },
};

// On the live site there is no desktop launcher, so the advice is different.
const hostedProblems = {
  backend: {
    title: 'The Markosh server is not answering',
    what: 'The app is open, but the online server cannot be reached, so you cannot sign in, load products or save changes.',
    fix: 'Check the internet connection, then press Check again. If it keeps happening, the server may be down: contact the administrator.',
  },
  database: {
    title: "The server's database is not responding",
    what: 'The online server is up but cannot reach its database, so no data can be read or saved.',
    fix: 'Contact the administrator. The database can be checked in cPanel > MySQL Databases.',
  },
  unknown: {
    title: 'The Markosh server returned an error',
    what: 'The server answered, but not with what the app expected.',
    fix: 'Press Check again in a minute. If it keeps happening, contact the administrator.',
  },
};

export async function checkHealth() {
  // On the live site, no internet is shown by the Offline badge and the app keeps working offline: no alarm needed.
  if (!viaProxy && !navigator.onLine) return { ok: true };
  let res;
  try {
    res = await fetch(`${base}/health`, { headers: { Accept: 'application/json' }, cache: 'no-store' });
  } catch (e) {
    // No answer at all: through the proxy that means the app server is down; called directly it means the backend is.
    return { ok: false, part: viaProxy ? 'frontend' : 'backend', detail: e.message };
  }
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  // The app server answers but cannot reach Laravel: its proxy returns an empty, non-JSON error.
  if (!isJson) return { ok: false, part: 'backend', detail: `HTTP ${res.status} from the app server proxy` };
  const data = await res.json().catch(() => ({}));
  if (data.database && !data.database.ok) return { ok: false, part: 'database', detail: data.database.error };
  if (!res.ok || !data.backend?.ok) return { ok: false, part: 'unknown', detail: `HTTP ${res.status}` };
  return { ok: true };
}

export function SystemStatus() {
  const [status, setStatus] = useState({ ok: true });
  const [checking, setChecking] = useState(false);

  const run = useCallback(async () => {
    setChecking(true);
    setStatus(await checkHealth());
    setChecking(false);
  }, []);

  useEffect(() => {
    run();
    const onFocus = () => run();
    window.addEventListener('focus', onFocus);
    window.addEventListener('markosh:server-error', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('markosh:server-error', onFocus);
    };
  }, [run]);

  // Check often while something is wrong, rarely when all is well.
  useEffect(() => {
    const id = setInterval(run, status.ok ? 60000 : 10000);
    return () => clearInterval(id);
  }, [run, status.ok]);

  if (status.ok) return null;
  const set = viaProxy ? problems : hostedProblems;
  const p = set[status.part] || set.unknown;
  return (
    <div role="alert" className="sticky top-0 z-50 border-b border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
      <div className="mx-auto flex max-w-5xl gap-3">
        <AlertTriangle size={20} className="mt-0.5 shrink-0 text-red-600" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-semibold">{p.title}</p>
          <p>{p.what}</p>
          <p><span className="font-medium">What to do:</span> {p.fix}</p>
          {status.detail && <p className="truncate text-xs text-red-700/80" title={status.detail}>Technical detail: {status.detail}</p>}
        </div>
        <button type="button" className="btn-ghost h-fit shrink-0" onClick={run} disabled={checking}>
          <RefreshCw size={14} className={checking ? 'animate-spin' : ''} /> Check again
        </button>
      </div>
    </div>
  );
}
