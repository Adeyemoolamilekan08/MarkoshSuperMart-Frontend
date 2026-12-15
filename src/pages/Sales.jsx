import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { api, getUser, naira } from '../api';
import { db } from '../db';
import { syncPending } from '../sync';

const badge = { pending: 'bg-amber-100 text-amber-800', failed: 'bg-red-100 text-red-800', conflict: 'bg-orange-100 text-orange-800', synced: 'bg-teal-100 text-teal-800' };

export default function Sales() {
  const [tick, setTick] = useState(0);
  const canRefund = getUser().role !== 'cashier';
  const refund = async (s) => {
    const reason = window.prompt(`Refund ${s.receipt_no}? Enter a reason:`);
    if (!reason) return;
    try { await api.post(`/sales/${s.id}/refund`, { reason }); setTick((t) => t + 1); } catch (e) { window.alert(e.response?.data?.message || 'Refund failed.'); }
  };
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const local = useLiveQuery(() => db.sales.where('status').anyOf('pending', 'failed').toArray(), [], []);

  useEffect(() => { api.get('/sales', { params: { search } }).then((r) => setRows(r.data.data)).catch(() => {}); }, [search, local.length, tick]);

  return (
    <div className="space-y-4">
      {local.length > 0 && (
        <div className="card space-y-2">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Waiting to sync</h2><button className="btn-ghost" onClick={syncPending}>Retry now</button></div>
          {local.map((s) => (
            <div key={s.uuid} className="flex items-center justify-between text-sm">
              <span>{new Date(s.sold_at).toLocaleString('en-NG')} - {s.items.length} item(s)</span>
              <span className="flex items-center gap-2">{s.message && <span className="text-xs text-red-700">{s.message}</span>}<span className={`rounded px-2 py-0.5 text-xs ${badge[s.status]}`}>{s.status}</span></span>
            </div>
          ))}
        </div>
      )}
      <input className="input" placeholder="Search receipt number" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['Receipt', 'Date', 'Cashier', 'Items', 'Payment', 'Total', 'Status', ''].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id} className="border-t border-slate-100" title={s.review_note || ''}>
                <td className="px-3 py-2">{s.receipt_no}</td><td className="px-3 py-2">{new Date(s.sold_at).toLocaleString('en-NG')}</td>
                <td className="px-3 py-2">{s.user?.name}</td><td className="px-3 py-2">{s.items.map((i) => `${i.qty}x ${i.name}`).join(', ')}</td>
                <td className="px-3 py-2 capitalize">{s.payment_method}</td><td className="px-3 py-2">{naira(s.total)}</td>
                <td className="px-3 py-2">{s.needs_review ? <span className={`rounded px-2 py-0.5 text-xs ${badge.conflict}`}>stock conflict: {s.review_note}</span> : s.status}</td>
                <td className="px-3 py-2">{canRefund && s.status === 'completed' && <button className="btn-ghost" onClick={() => refund(s)}>Refund</button>}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan="8" className="px-3 py-6 text-center text-slate-400">No sales found.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
