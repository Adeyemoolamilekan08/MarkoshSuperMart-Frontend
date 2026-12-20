import { useEffect, useState } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import { api, can, errorText, getBranch, getBranchId } from '../api';
import { Field, Modal, alertBox, confirmBox, promptBox } from '../ui';

const badge = {
  requested: 'bg-amber-100 text-amber-800', in_transit: 'bg-blue-100 text-blue-800', received: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800', cancelled: 'bg-slate-200 text-slate-600',
};
const label = { requested: 'Waiting for approval', in_transit: 'On its way', received: 'Received', rejected: 'Rejected', cancelled: 'Cancelled' };

// Stock moves in three steps: the receiving branch (or sender) requests, the SENDING branch approves (stock leaves it),
// then the RECEIVING branch confirms what actually arrived.
export default function Transfers() {
  const here = getBranchId();
  const branch = getBranch();
  const [rows, setRows] = useState([]);
  const [others, setOthers] = useState([]);
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState(null);
  const [act, setAct] = useState(null); // { kind: 'approve' | 'receive', transfer, qty: {itemId: n} }
  const [error, setError] = useState('');

  const load = () => api.get('/transfers').then((r) => setRows(r.data.data));
  useEffect(() => {
    load();
    api.get('/transfers/branches').then((r) => setOthers(r.data));
    api.get('/products', { params: { all: 1 } }).then((r) => setProducts(r.data.filter((p) => p.scope === 'shared')));
  }, []);

  const openNew = () => { setError(''); setForm({ direction: 'request', other: others[0]?.id ?? '', note: '', items: [{ product_id: '', qty: 1 }] }); };
  const setItem = (i, patch) => setForm({ ...form, items: form.items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)) });

  const create = async (e) => {
    e.preventDefault(); setError('');
    const out = form.direction === 'send';
    try {
      await api.post('/transfers', {
        from_branch_id: out ? here : Number(form.other), to_branch_id: out ? Number(form.other) : here, note: form.note || undefined,
        items: form.items.filter((i) => i.product_id).map((i) => ({ product_id: Number(i.product_id), qty: Number(i.qty) })),
      });
      setForm(null); load();
    } catch (err) { setError(errorText(err)); }
  };

  const run = async (t, path, body) => {
    try { await api.post(`/transfers/${t.id}/${path}`, body); setAct(null); load(); } catch (err) { setError(errorText(err)); alertBox(errorText(err)); }
  };
  const reject = async (t) => { const reason = await promptBox('Why are you rejecting this request?'); if (reason) run(t, 'reject', { reason }); };
  const cancel = async (t) => { if (await confirmBox('Cancel this request?')) run(t, 'cancel', {}); };

  const startAct = (kind, t) => {
    setError('');
    setAct({ kind, transfer: t, qty: Object.fromEntries(t.items.map((i) => [i.id, kind === 'approve' ? i.qty_requested : i.qty_sent])) });
  };
  const submitAct = (e) => {
    e.preventDefault();
    const { kind, transfer, qty } = act;
    const items = transfer.items.map((i) => (kind === 'approve' ? { id: i.id, qty_sent: Number(qty[i.id]) } : { id: i.id, qty_received: Number(qty[i.id]) }));
    run(transfer, kind === 'approve' ? 'approve' : 'receive', { items });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div><h1 className="text-xl font-semibold">Stock transfers</h1><p className="text-sm text-slate-500">{branch?.name} branch</p></div>
        {can('transfer.request') && <button className="btn" onClick={openNew} disabled={others.length === 0}><Plus size={16} /> New transfer</button>}
      </div>

      <div className="space-y-3">
        {rows.map((t) => (
          <div key={t.id} className="card space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-medium">{t.reference} <span className="flex items-center gap-1 text-slate-600">{t.from.name} <ArrowRight size={14} /> {t.to.name}</span></div>
              <span className={`rounded px-2 py-0.5 text-xs ${badge[t.status]}`}>{label[t.status]}{t.has_variance && ' - shortfall'}</span>
            </div>
            <table className="w-full text-sm">
              <thead className="text-left text-xs font-medium text-slate-500"><tr><th>Product</th><th>Requested</th><th>Sent</th><th>Received</th></tr></thead>
              <tbody>{t.items.map((i) => (
                <tr key={i.id} className="border-t border-slate-100">
                  <td className="py-1">{i.product?.name}</td><td>{i.qty_requested}</td><td>{i.qty_sent ?? '-'}</td>
                  <td className={i.qty_received !== null && i.qty_received < i.qty_sent ? 'font-semibold text-red-600' : ''}>{i.qty_received ?? '-'}</td>
                </tr>))}
              </tbody>
            </table>
            <p className="text-xs text-slate-500">
              Requested by {t.requester?.name} on {new Date(t.created_at).toLocaleDateString('en-NG')}
              {t.approver && ` · Approved by ${t.approver.name}`}{t.receiver && ` · Received by ${t.receiver.name}`}{t.close_reason && ` · ${t.close_reason}`}
            </p>
            <div className="flex flex-wrap gap-2">
              {t.status === 'requested' && here === t.from_branch_id && can('transfer.approve') && <>
                <button className="btn" onClick={() => startAct('approve', t)}>Approve and send</button>
                <button className="btn-ghost" onClick={() => reject(t)}>Reject</button>
              </>}
              {t.status === 'requested' && can('transfer.request') && <button className="btn-ghost" onClick={() => cancel(t)}>Cancel</button>}
              {t.status === 'in_transit' && here === t.to_branch_id && can('transfer.receive') && <button className="btn" onClick={() => startAct('receive', t)}>Confirm received</button>}
              {t.status === 'requested' && here === t.to_branch_id && <span className="text-xs text-slate-500">Waiting for {t.from.name} to approve.</span>}
              {t.status === 'in_transit' && here === t.from_branch_id && <span className="text-xs text-slate-500">Waiting for {t.to.name} to confirm receipt.</span>}
            </div>
          </div>
        ))}
        {rows.length === 0 && <p className="card text-center text-sm text-slate-400">No transfers yet.</p>}
      </div>

      {form && (
        <Modal title="New stock transfer" onClose={() => setForm(null)}>
          <form onSubmit={create} className="space-y-3">
            {error && <p className="text-sm text-red-700">{error}</p>}
            <label className="block text-sm">I want to
              <select className="input mt-1" value={form.direction} onChange={(e) => setForm({ ...form, direction: e.target.value })}>
                <option value="request">Request stock from another branch</option><option value="send">Send stock to another branch</option>
              </select>
            </label>
            <label className="block text-sm">{form.direction === 'request' ? 'From branch' : 'To branch'}
              <select className="input mt-1" value={form.other} onChange={(e) => setForm({ ...form, other: e.target.value })} required>
                {others.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </label>
            {form.items.map((it, i) => (
              <div key={i} className="flex gap-2">
                <select className="input" value={it.product_id} onChange={(e) => setItem(i, { product_id: e.target.value })} required>
                  <option value="">Choose product</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.quantity} here)</option>)}
                </select>
                <input className="input w-24" type="number" min="1" value={it.qty} onChange={(e) => setItem(i, { qty: e.target.value })} required />
              </div>
            ))}
            <button type="button" className="btn-ghost" onClick={() => setForm({ ...form, items: [...form.items, { product_id: '', qty: 1 }] })}>Add another product</button>
            <Field label="Note (optional)" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            <p className="text-xs text-slate-500">Only products shared by all branches can be transferred. Stock does not move until the sending branch approves.</p>
            <button className="btn w-full">Submit request</button>
          </form>
        </Modal>
      )}

      {act && (
        <Modal title={act.kind === 'approve' ? `Send stock: ${act.transfer.reference}` : `Confirm what arrived: ${act.transfer.reference}`} onClose={() => setAct(null)}>
          <form onSubmit={submitAct} className="space-y-3">
            {error && <p className="text-sm text-red-700">{error}</p>}
            <p className="text-xs text-slate-500">{act.kind === 'approve' ? 'Stock leaves your branch as soon as you approve. Lower a quantity if you cannot send it all.' : 'Count the goods. If fewer arrived, enter the real number; the difference is recorded as a shortfall.'}</p>
            {act.transfer.items.map((i) => (
              <label key={i.id} className="flex items-center justify-between gap-3 text-sm">
                <span>{i.product?.name} <span className="text-slate-400">({act.kind === 'approve' ? `asked ${i.qty_requested}` : `sent ${i.qty_sent}`})</span></span>
                <input className="input w-24" type="number" min="0" max={act.kind === 'approve' ? i.qty_requested : i.qty_sent} value={act.qty[i.id]} onChange={(e) => setAct({ ...act, qty: { ...act.qty, [i.id]: e.target.value } })} required />
              </label>
            ))}
            <button className="btn w-full">{act.kind === 'approve' ? 'Approve and send' : 'Confirm received'}</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
