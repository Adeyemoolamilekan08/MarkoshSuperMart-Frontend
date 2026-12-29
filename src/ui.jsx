import { Component, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

export const Table = ({ cols, rows, empty = 'Nothing here yet.' }) => (
  <div className="table-wrap">
    <table>
      <thead><tr>{cols.map(([h]) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => <tr key={r.id ?? i}>{cols.map(([h, f]) => <td key={h}>{f(r)}</td>)}</tr>)}
        {rows.length === 0 && <tr><td colSpan={cols.length} className="py-10 text-center text-slate-400">{empty}</td></tr>}
      </tbody>
    </table>
  </div>
);

export const Modal = ({ title, onClose, children }) => (
  <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
    <div className="card max-h-full w-full max-w-md space-y-3 overflow-auto p-5 shadow-xl">
      <div className="flex items-center justify-between"><h2 className="text-base">{title}</h2><button onClick={onClose} className="rounded-md p-1 text-slate-500 transition hover:bg-slate-100 hover:text-ink" aria-label="Close"><X size={18} /></button></div>
      {children}
    </div>
  </div>
);

export const Field = ({ label, ...props }) => <label className="block text-sm font-medium text-slate-700">{label}<input className="input mt-1 font-normal" {...props} /></label>;

export const PageHead = ({ title, sub, children }) => (
  <div className="page-head">
    <div><h1>{title}</h1>{sub && <p className="page-sub">{sub}</p>}</div>
    {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
  </div>
);

/** Page number that goes back to 1 by itself whenever the search or filters (the key) change. */
export function usePage(key) {
  const [s, set] = useState({ key, n: 1 });
  return [s.key === key ? s.n : 1, (n) => set({ key, n })];
}

export const Pager = ({ page, last, total, onPage }) => (
  last > 1 || total > 0 ? (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
      <span>{total} in total</span>
      <div className="flex items-center gap-2">
        <button type="button" className="btn-ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button>
        <span>Page {page} of {last}</span>
        <button type="button" className="btn-ghost" disabled={page >= last} onClick={() => onPage(page + 1)}>Next</button>
      </div>
    </div>
  ) : null
);

/*
 * In-app replacements for the browser's confirm / prompt / alert boxes, so every question looks the same.
 * Call them like the originals but with await:  if (!(await confirmBox('Delete it?'))) return;
 * promptBox resolves to the typed text, or null if cancelled. If the host is not on screen they fall back to the browser's own box.
 */
let show = null;
const ask = (spec, fallback) => new Promise((resolve) => (show ? show({ ...spec, resolve }) : resolve(fallback())));
export const confirmBox = (message) => ask({ kind: 'confirm', message }, () => window.confirm(message));
export const promptBox = (message, initial = '') => ask({ kind: 'prompt', message, initial }, () => window.prompt(message, initial));
export const alertBox = (message) => ask({ kind: 'alert', message }, () => { window.alert(message); return true; });

export function DialogHost() {
  const [d, setD] = useState(null);
  const [text, setText] = useState('');
  const field = useRef(null);
  useEffect(() => {
    show = (spec) => { setText(spec.initial ?? ''); setD(spec); };
    return () => { show = null; };
  }, []);
  useEffect(() => { if (d?.kind === 'prompt') field.current?.focus(); }, [d]);
  if (!d) return null;
  const close = (value) => { d.resolve(value); setD(null); };
  const cancelValue = d.kind === 'prompt' ? null : d.kind === 'alert' ? true : false;
  const okValue = d.kind === 'prompt' ? text : true;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onKeyDown={(e) => { if (e.key === 'Escape') close(cancelValue); }}>
      <div role="dialog" aria-modal="true" aria-label={d.message} className="card w-full max-w-md space-y-4 p-5 shadow-xl">
        <p className="whitespace-pre-line text-sm text-slate-700">{d.message}</p>
        {d.kind === 'prompt' && (
          <input ref={field} className="input" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') close(okValue); }} />
        )}
        <div className="flex justify-end gap-2">
          {d.kind !== 'alert' && <button type="button" className="btn-ghost" onClick={() => close(cancelValue)}>Cancel</button>}
          <button type="button" autoFocus={d.kind !== 'prompt'} className="btn" onClick={() => close(okValue)}>{d.kind === 'confirm' ? 'Confirm' : 'OK'}</button>
        </div>
      </div>
    </div>
  );
}

/** If a screen crashes, show a message and a way back instead of a blank white page. */
export class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { console.error('Screen crashed:', error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto mt-16 max-w-md space-y-3 px-4 text-center">
        <h1>This page could not be shown</h1>
        <p className="text-sm text-slate-600">Something unexpected happened on this screen. Your data is safe. Reload the page. If it keeps happening, tell the administrator which page you were on.</p>
        <p className="truncate text-xs text-slate-400" title={String(this.state.error?.message)}>{String(this.state.error?.message || '')}</p>
        <div className="flex justify-center gap-2">
          <button type="button" className="btn" onClick={() => window.location.reload()}>Reload</button>
          <button type="button" className="btn-ghost" onClick={() => { window.location.href = '/'; }}>Go to start</button>
        </div>
      </div>
    );
  }
}
