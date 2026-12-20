import { useEffect, useState } from 'react';
import { api, can, errorText, naira } from '../api';
import { Table, promptBox } from '../ui';

const badge = { pending: 'bg-amber-100 text-amber-800', approved: 'bg-emerald-100 text-emerald-800', rejected: 'bg-red-100 text-red-800', cancelled: 'bg-slate-100 text-slate-500' };

/** Selling price changes proposed by managers, waiting for the owner. Turn the rule on in Settings (price_change_approval = 1). */
export default function PriceRequests() {
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState('pending');
  const [error, setError] = useState('');
  const load = () => api.get('/price-changes', { params: { status: status || undefined } }).then((r) => setRows(r.data.data)).catch((e) => setError(errorText(e)));
  useEffect(() => { load(); }, [status]);
  const act = async (id, action) => {
    const note = action === 'reject' ? await promptBox('Reason (optional)') || undefined : undefined;
    try { setError(''); await api.post(`/price-changes/${id}/${action}`, { note }); load(); } catch (e) { setError(errorText(e)); }
  };
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold">Price change requests</h1>
      <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)}><option value="pending">Waiting</option><option value="">All</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <Table rows={rows} empty="No price requests." cols={[
        ['When', (r) => new Date(r.created_at).toLocaleString('en-NG')], ['Branch', (r) => r.branch?.code], ['Product', (r) => r.product?.name], ['From', (r) => naira(r.old_price)], ['To', (r) => <b>{naira(r.new_price)}</b>],
        ['Asked by', (r) => r.requester?.name], ['Status', (r) => <span className={`rounded px-2 py-0.5 text-xs ${badge[r.status]}`}>{r.status}</span>],
        ['', (r) => r.status === 'pending' && (
          <span className="flex gap-1">
            {can('prices.approve') && <><button className="btn" onClick={() => act(r.id, 'approve')}>Approve</button><button className="btn-ghost" onClick={() => act(r.id, 'reject')}>Reject</button></>}
            <button className="btn-ghost" onClick={() => act(r.id, 'cancel')}>Withdraw</button>
          </span>),
        ],
      ]} />
    </div>
  );
}
