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
