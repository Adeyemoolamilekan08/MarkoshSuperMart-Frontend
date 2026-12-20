import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { api, can, errorText, naira } from '../api';
import { Modal, Pager, alertBox, confirmBox, promptBox, usePage } from '../ui';
import { db } from '../db';
import { discardSale, syncPending } from '../sync';
import { getBranchId, getUser } from '../api';

const badge = { pending: 'bg-amber-100 text-amber-800', rejected: 'bg-red-100 text-red-800', attention: 'bg-red-100 text-red-800', conflict: 'bg-orange-100 text-orange-800', synced: 'bg-teal-100 text-teal-800' };

export default function Sales() {
  const [tick, setTick] = useState(0);
  const canRefund = can('sales.refund');
  const [refunding, setRefunding] = useState(null); // { sale, qty: {itemId: n}, restock: {itemId: bool}, reason, error }
  const startRefund = (s) => setRefunding({ sale: s, qty: Object.fromEntries(s.items.map((i) => [i.id, i.qty - i.refunded_qty])), restock: {}, reason: '', error: '' });
  const submitRefund = async (e) => {
    e.preventDefault();
    const { sale, qty, restock, reason } = refunding;
    const items = sale.items.filter((i) => Number(qty[i.id]) > 0).map((i) => ({ sale_item_id: i.id, qty: Number(qty[i.id]), restock: restock[i.id] !== false }));
    if (!items.length) return setRefunding({ ...refunding, error: 'Choose at least one item to refund.' });
    try { await api.post(`/sales/${sale.id}/refund`, { reason, items }); setRefunding(null); setTick((t) => t + 1); } catch (err) { setRefunding({ ...refunding, error: errorText(err) }); }
  };
  const refundValue = (i, n) => {
    const net = Number(i.line_total) - Number(i.loyalty_alloc || 0);
    const left = i.qty - i.refunded_qty;
    return n >= left ? net - Number(i.refunded_amount || 0) : (net / i.qty) * n;
  };
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [flt, setFlt] = useState({ from: '', to: '', status: '', payment_method: '' });
  const [page, setPage] = usePage(JSON.stringify([search, flt]));
  const [pageInfo, setPageInfo] = useState({ last: 1, total: 0 });
  const me = getUser();
  const reviewer = can('sales.review');
  const [rejectedLogs, setRejectedLogs] = useState([]);
  // Only this user's sales in this branch are listed. Others stay on the device, held until their owner signs in.
  const local = useLiveQuery(() => db.sales.where('status').anyOf('pending', 'rejected', 'attention').filter((s) => s.user_id === me?.id && s.branch_id === getBranchId()).toArray(), [], []);
  const held = useLiveQuery(() => db.sales.where('status').anyOf('pending', 'rejected', 'attention').filter((s) => s.user_id !== me?.id || s.branch_id !== getBranchId()).count(), [], 0);
  const discard = async (s) => { if (await confirmBox('Discard this sale from the device? The customer was served, so make sure a manager has it written down first.')) await discardSale(s.uuid); };
  const markReviewed = async (s) => { const note = await promptBox('How was this resolved?'); if (note) try { await api.post(`/sales/${s.id}/review`, { note }); setTick((t) => t + 1); } catch (e) { alertBox(errorText(e)); } };
  const loadRejected = () => reviewer && api.get('/sync/rejected').then((r) => setRejectedLogs(r.data)).catch(() => {});
  useEffect(() => { loadRejected(); }, [tick]);
  const resolveLog = async (l) => { const note = await promptBox('How was this handled? (for example: entered by hand as receipt IBD-000123)'); if (note) try { await api.post(`/sync/rejected/${l.id}/resolve`, { note }); loadRejected(); } catch (e) { alertBox(errorText(e)); } };

  useEffect(() => { api.get('/sales', { params: { search, page, ...Object.fromEntries(Object.entries(flt).filter(([, v]) => v)) } }).then((r) => { setRows(r.data.data); setPageInfo({ last: r.data.last_page, total: r.data.total }); }).catch(() => {}); }, [search, flt, page, local.length, tick]);

  return (
    <div className="space-y-4">
      {local.length > 0 && (
        <div className="card space-y-2">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Sales on this device</h2><button className="btn-ghost" onClick={syncPending}>Retry now</button></div>
          {local.map((s) => (
            <div key={s.uuid} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{new Date(s.sold_at).toLocaleString('en-NG')} - {s.items.length} item(s) · {s.payment_method}</span>
              <span className="flex items-center gap-2">
                {s.message && <span className="text-xs text-red-700">{s.message}</span>}
                <span className={`rounded px-2 py-0.5 text-xs ${badge[s.status]}`}>{s.status === 'attention' ? 'needs attention' : s.status}</span>
                {['rejected', 'attention'].includes(s.status) && <button className="btn-ghost" onClick={() => discard(s)}>Discard</button>}
              </span>
            </div>
          ))}
        </div>
      )}
      {held > 0 && <p className="text-xs text-slate-500">{held} more queued sale(s) on this device belong to another branch or user. They are sent when that user signs in.</p>}
      {rejectedLogs.length > 0 && (
        <div className="card space-y-2 border-red-200">
          <h2 className="font-semibold text-red-800">Offline sales the server refused ({rejectedLogs.length})</h2>
          <p className="text-xs text-slate-500">These were sold at the counter but could not be recorded. Enter them by hand if needed, then mark them handled.</p>
          {rejectedLogs.map((l) => (
            <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{new Date(l.created_at).toLocaleString('en-NG')} · {l.user?.name} · {(l.payload?.items || []).length} item(s), {l.payload?.payment_method}<span className="ml-2 text-xs text-red-700">{l.message}</span></span>
              <button className="btn-ghost" onClick={() => resolveLog(l)}>Mark handled</button>
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <input className="input w-auto" placeholder="Search receipt number" value={search} onChange={(e) => setSearch(e.target.value)} />
        <input className="input w-auto" type="date" value={flt.from} onChange={(e) => setFlt({ ...flt, from: e.target.value })} />
        <input className="input w-auto" type="date" value={flt.to} onChange={(e) => setFlt({ ...flt, to: e.target.value })} />
        <select className="input w-auto" value={flt.status} onChange={(e) => setFlt({ ...flt, status: e.target.value })}><option value="">Any status</option><option value="completed">Completed</option><option value="partially_refunded">Partly refunded</option><option value="refunded">Refunded</option></select>
        <select className="input w-auto" value={flt.payment_method} onChange={(e) => setFlt({ ...flt, payment_method: e.target.value })}><option value="">Any payment</option><option value="cash">Cash</option><option value="card">Card</option><option value="transfer">Transfer</option></select>
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-medium text-slate-500"><tr>{['Receipt', 'Date', 'Cashier', 'Items', 'Payment', 'Total', 'Status', ''].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id} className="border-t border-slate-100" title={s.review_note || ''}>
                <td className="px-3 py-2">{s.receipt_no}</td><td className="px-3 py-2">{new Date(s.sold_at).toLocaleString('en-NG')}</td>
                <td className="px-3 py-2">{s.user?.name}{s.customer && <p className="text-xs text-slate-400">for {s.customer.name}</p>}</td><td className="px-3 py-2">{s.items.map((i) => <div key={i.id}>{i.qty}x {i.name}{i.refunded_qty > 0 && <span className="ml-1 text-xs text-red-700">({i.refunded_qty} refunded)</span>}{Number(i.discount_amount) > 0 && <span className="ml-1 text-xs text-emerald-700">(-{naira(i.discount_amount)} {i.discount_label})</span>}</div>)}</td>
                <td className="px-3 py-2 capitalize">{s.payment_method}</td><td className="px-3 py-2">{naira(s.total)}</td>
                <td className="px-3 py-2">{s.needs_review && !s.reviewed_at ? <span className={`rounded px-2 py-0.5 text-xs ${badge.conflict}`}>needs review: {s.review_note}</span> : s.needs_review ? <span className="text-xs text-slate-500">reviewed: {s.review_resolution}</span> : s.status.replace('_', ' ')}</td>
                <td className="space-x-1 px-3 py-2">{reviewer && s.needs_review && !s.reviewed_at && <button className="btn-ghost" onClick={() => markReviewed(s)}>Mark reviewed</button>}{canRefund && ['completed', 'partially_refunded'].includes(s.status) && <button className="btn-ghost" onClick={() => startRefund(s)}>Refund</button>}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan="8" className="px-3 py-6 text-center text-slate-400">No sales found.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager page={page} last={pageInfo.last} total={pageInfo.total} onPage={setPage} />
      {refunding && (
        <Modal title={`Refund ${refunding.sale.receipt_no}`} onClose={() => setRefunding(null)}>
          <form onSubmit={submitRefund} className="space-y-3">
            <p className="text-sm text-slate-500">Choose how many of each item to refund. The customer gets back what they actually paid for those items.</p>
            {refunding.sale.items.filter((i) => i.qty - i.refunded_qty > 0).map((i) => (
              <div key={i.id} className="space-y-1 text-sm">
                <div className="flex items-center gap-2">
                  <span className="flex-1">{i.name} <span className="text-xs text-slate-400">({i.qty - i.refunded_qty} left)</span></span>
                  <input className="input w-16" type="number" min="0" max={i.qty - i.refunded_qty} value={refunding.qty[i.id]} onChange={(e) => setRefunding({ ...refunding, qty: { ...refunding.qty, [i.id]: e.target.value } })} />
                  <span className="w-24 text-right">{naira(refundValue(i, Number(refunding.qty[i.id]) || 0))}</span>
                </div>
                <label className="flex items-center gap-1 text-xs text-slate-500"><input type="checkbox" checked={refunding.restock[i.id] !== false} onChange={(e) => setRefunding({ ...refunding, restock: { ...refunding.restock, [i.id]: e.target.checked } })} /> Put back on the shelf (untick if damaged)</label>
              </div>
            ))}
            <input className="input" placeholder="Reason" value={refunding.reason} onChange={(e) => setRefunding({ ...refunding, reason: e.target.value })} required />
            {refunding.error && <p className="text-sm text-red-700">{refunding.error}</p>}
            <button className="btn w-full">Refund</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
