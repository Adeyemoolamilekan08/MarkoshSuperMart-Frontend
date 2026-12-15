import { X } from 'lucide-react';

export const Table = ({ cols, rows, empty = 'Nothing here yet.' }) => (
  <div className="card overflow-x-auto p-0">
    <table className="w-full text-left text-sm">
      <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{cols.map(([h]) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
      <tbody>
        {rows.map((r, i) => <tr key={r.id ?? i} className="border-t border-slate-100">{cols.map(([h, f]) => <td key={h} className="px-3 py-2">{f(r)}</td>)}</tr>)}
        {rows.length === 0 && <tr><td colSpan={cols.length} className="px-3 py-6 text-center text-slate-400">{empty}</td></tr>}
      </tbody>
    </table>
  </div>
);

export const Modal = ({ title, onClose, children }) => (
  <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
    <div className="card max-h-full w-full max-w-md space-y-3 overflow-auto">
      <div className="flex items-center justify-between"><h2 className="font-semibold">{title}</h2><button onClick={onClose}><X size={18} /></button></div>
      {children}
    </div>
  </div>
);

export const Field = ({ label, ...props }) => <label className="block text-sm">{label}<input className="input mt-1" {...props} /></label>;
