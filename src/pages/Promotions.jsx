import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api, can, errorText, getBranch, naira } from '../api';
import { Field, Modal } from '../ui';

const badge = {
  active: 'bg-emerald-100 text-emerald-800', scheduled: 'bg-blue-100 text-blue-800', pending: 'bg-amber-100 text-amber-800',
  rejected: 'bg-red-100 text-red-800', paused: 'bg-slate-200 text-slate-600', ended: 'bg-slate-200 text-slate-600',
};
const blank = { name: '', product_id: '', type: 'percent', value: '', starts_at: '', ends_at: '', all_branches: false };

// Per-product offers. The server prices every sale from these rules, so nothing here can be bypassed from the till.
export default function Promotions() {
  const branch = getBranch();
  const [rows, setRows] = useState([]);
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const canApprove = can('discount.approve');
  const isOwner = can('discount.override_limit');

  const load = () => api.get('/promotions').then((r) => setRows(r.data));
  useEffect(() => { load(); api.get('/products', { params: { all: 1 } }).then((r) => setProducts(r.data)); }, []);

  const act = async (id, what) => { setError(''); try { await api.post(`/promotions/${id}/${what}`, what === 'reject' ? { reason: prompt('Reason (optional)') || null } : {}); load(); } catch (e) { setError(errorText(e)); } };
  const save = async (e) => {
    e.preventDefault(); setError('');
    try {
      await api.post('/promotions', { ...form, starts_at: form.starts_at || null, ends_at: form.ends_at || null });
      setForm(null); load();
    } catch (err) { setError(errorText(err)); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div><h1 className="text-lg font-semibold">Promotions</h1><p className="text-sm text-slate-500">Discounts on single products. Items without a promotion keep their normal price.</p></div>
        <button className="btn" onClick={() => setForm({ ...blank })}><Plus size={16} /> New promotion</button>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-medium text-slate-500"><tr>{['Offer', 'Product', 'Where', 'Discount', 'When', 'Status', ''].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="border-t border-slate-100">
                <td className="px-3 py-2">{p.name}<p className="text-xs text-slate-400">by {p.creator?.name}</p></td>
                <td className="px-3 py-2">{p.product?.name}</td>
                <td className="px-3 py-2">{p.branch?.name || 'All branches'}</td>
                <td className="px-3 py-2">{p.type === 'percent' ? `${Number(p.value)}%` : `${naira(p.value)} each`}</td>
                <td className="px-3 py-2 text-xs">{p.starts_at ? new Date(p.starts_at).toLocaleString('en-NG') : 'Now'} → {p.ends_at ? new Date(p.ends_at).toLocaleString('en-NG') : 'No end'}</td>
                <td className="px-3 py-2"><span className={`rounded px-2 py-0.5 text-xs ${badge[p.state]}`}>{p.state}</span></td>
                <td className="space-x-1 px-3 py-2 text-right">
                  {canApprove && p.status === 'pending' && <><button className="btn-ghost" onClick={() => act(p.id, 'approve')}>Approve</button><button className="btn-ghost" onClick={() => act(p.id, 'reject')}>Reject</button></>}
                  {canApprove && p.status === 'approved' && <button className="btn-ghost" onClick={() => act(p.id, 'toggle')}>{p.is_active ? 'Pause' : 'Resume'}</button>}
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan="7" className="px-3 py-6 text-center text-slate-400">No promotions yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {form && (
        <Modal title="New promotion" onClose={() => setForm(null)}>
          <form onSubmit={save} className="space-y-3">
            <Field label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            <label className="block text-sm">Product
              <select className="input mt-1" value={form.product_id} onChange={(e) => setForm({ ...form, product_id: e.target.value })} required>
                <option value="">Choose…</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name} ({naira(p.selling_price)})</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-sm">Type
                <select className="input mt-1" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}><option value="percent">Percent off</option><option value="fixed">Naira off each</option></select>
              </label>
              <Field label="Value" type="number" min="0" step="0.01" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} required />
              <Field label="Starts (optional)" type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} />
              <Field label="Ends (optional)" type="datetime-local" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} />
            </div>
            {isOwner
              ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.all_branches} onChange={(e) => setForm({ ...form, all_branches: e.target.checked })} /> All branches (otherwise only {branch?.name || 'this branch'})</label>
              : <p className="text-xs text-slate-500">This promotion will apply in {branch?.name} only.</p>}
            {!canApprove && <p className="text-xs text-amber-700">It will wait for a manager or the owner to approve it.</p>}
            {error && <p className="text-sm text-red-700">{error}</p>}
            <button className="btn w-full">Save promotion</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
