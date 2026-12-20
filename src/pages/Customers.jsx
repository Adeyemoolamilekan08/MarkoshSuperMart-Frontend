import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api, can, errorText, naira } from '../api';
import { Field, Modal, Pager, alertBox, promptBox, usePage } from '../ui';

const when = (d) => (d ? new Date(d).toLocaleDateString('en-NG') : '');
const label = { earn: 'Earned', redeem: 'Used', reversal: 'Taken back (refund)', restore: 'Returned (refund)', adjust: 'Adjusted' };

// One customer list for every branch. Purchase history shows the branch you are working in.
export default function Customers() {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [page, setPage] = usePage(q);
  const [pageInfo, setPageInfo] = useState({ last: 1, total: 0 });
  const [form, setForm] = useState(null);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const loyaltyOn = JSON.parse(localStorage.getItem('settings') || '{}').loyalty_enabled === '1';

  const load = () => api.get('/customers', { params: { search: q, all: 1, page } }).then((r) => { setRows(r.data.data); setPageInfo({ last: r.data.last_page, total: r.data.total }); });
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [q, page]);

  const save = async (e) => {
    e.preventDefault(); setError('');
    try { form.id ? await api.put(`/customers/${form.id}`, form) : await api.post('/customers', form); setForm(null); load(); } catch (err) { setError(errorText(err)); }
  };
  const open = (c) => api.get(`/customers/${c.id}`).then((r) => setDetail(r.data));
  const adjust = async () => {
    const points = Number(await promptBox('Points to add (negative to remove):'));
    if (!points) return;
    const note = await promptBox('Reason:');
    if (!note) return;
    try { await api.post(`/customers/${detail.customer.id}/loyalty`, { points, note }); open(detail.customer); load(); } catch (err) { alertBox(errorText(err)); }
  };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between"><h1 className="text-xl font-semibold">Customers</h1><button className="btn" onClick={() => { setError(''); setForm({ name: '', phone: '' }); }}><Plus size={16} /> New customer</button></div>
      <input className="input" placeholder="Search by name or phone (at least 2 characters)" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-medium text-slate-500"><tr>{['Name', 'Phone', 'Email', loyaltyOn ? 'Points' : '', ''].filter((h, i) => h || i === 4).map((h, i) => <th key={i} className="px-3 py-2">{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className="border-t border-slate-100">
                <td className={`px-3 py-2 ${c.is_active ? '' : 'text-slate-400 line-through'}`}>{c.name}</td><td className="px-3 py-2">{c.phone}</td><td className="px-3 py-2">{c.email}</td>
                {loyaltyOn && <td className="px-3 py-2">{c.loyalty_points}</td>}
                <td className="space-x-1 px-3 py-2 text-right"><button className="btn-ghost" onClick={() => open(c)}>History</button><button className="btn-ghost" onClick={() => { setError(''); setForm(c); }}>Edit</button></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan="5" className="px-3 py-6 text-center text-slate-400">{q.trim().length === 1 ? 'Type at least 2 characters.' : 'No customers found.'}</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager page={page} last={pageInfo.last} total={pageInfo.total} onPage={setPage} />

      {form && (
        <Modal title={form.id ? 'Edit customer' : 'New customer'} onClose={() => setForm(null)}>
          <form onSubmit={save} className="space-y-3">
            {error && <p className="text-sm text-red-700">{error}</p>}
            <Field label="Name" value={form.name} onChange={set('name')} required />
            <Field label="Phone" value={form.phone} onChange={set('phone')} required />
            <Field label="Email" type="email" value={form.email ?? ''} onChange={set('email')} />
            <Field label="Address" value={form.address ?? ''} onChange={set('address')} />
            {form.id && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_active !== false} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Active</label>}
            <button className="btn w-full">Save</button>
          </form>
        </Modal>
      )}

      {detail && (
        <Modal title={detail.customer.name} onClose={() => setDetail(null)}>
          <p className="text-sm text-slate-500">{detail.customer.phone}</p>
          <p className="text-sm">{detail.visits} visit(s) · spent {naira(detail.spent)} (after refunds) · last visit {when(detail.last_visit) || '-'}</p>
          {loyaltyOn && <p className="flex items-center justify-between text-sm font-medium">Points balance: {detail.customer.loyalty_points}{can('loyalty.adjust') && <button className="btn-ghost" onClick={adjust}>Adjust</button>}</p>}
          <p className="text-sm font-semibold text-slate-700">Recent purchases</p>
          {detail.recent_sales.map((s) => <p key={s.id} className="flex justify-between text-sm"><span>{when(s.sold_at)} · {s.receipt_no}{s.status !== 'completed' && ` (${s.status.replace('_', ' ')})`}</span><span>{naira(s.total)}</span></p>)}
          {detail.recent_sales.length === 0 && <p className="text-sm text-slate-400">No purchases here yet.</p>}
          {loyaltyOn && detail.loyalty.length > 0 && <>
            <p className="text-sm font-semibold text-slate-700">Points history</p>
            {detail.loyalty.map((l) => <p key={l.id} className="flex justify-between text-sm"><span>{when(l.created_at)} · {label[l.type]}{l.branch ? ` (${l.branch.code})` : ''}</span><span>{l.points > 0 ? '+' : ''}{l.points} → {l.balance_after}</span></p>)}
          </>}
        </Modal>
      )}
    </div>
  );
}
