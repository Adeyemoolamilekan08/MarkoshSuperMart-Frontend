import { useEffect, useState } from 'react';
import { api, can, errorText, getBranch, naira } from '../api';
import { Field, Modal, Table, promptBox } from '../ui';

const today = () => new Date().toISOString().slice(0, 10);
const blank = () => ({ expense_category_id: '', description: '', amount: '', spent_on: today(), payment_method: 'cash', reference: '', from_till: false });

// Expenses belong to the branch you are working in. A mistake is voided (owner only, with a reason), never deleted.
export default function Expenses() {
  const [rows, setRows] = useState([]);
  const [cats, setCats] = useState([]);
  const [form, setForm] = useState(blank());
  const [file, setFile] = useState(null);
  const [filter, setFilter] = useState({ from: '', to: '', category_id: '', with_voided: false });
  const [newCat, setNewCat] = useState('');
  const [error, setError] = useState('');
  const canVoid = can('expenses.void');

  const load = () => api.get('/expenses', { params: { ...filter, with_voided: filter.with_voided ? 1 : 0 } }).then((r) => setRows(r.data.data));
  const loadCats = () => api.get('/expense-categories').then((r) => setCats(r.data));
  useEffect(() => { loadCats(); }, []);
  useEffect(() => { load(); }, [filter]);

  const save = async (e) => {
    e.preventDefault();
    const body = new FormData();
    Object.entries(form).forEach(([k, v]) => { if (k === 'from_till') { if (v && form.payment_method === 'cash') body.append(k, '1'); } else if (v !== '') body.append(k, v); });
    if (file) body.append('attachment', file);
    try { await api.post('/expenses', body); setForm(blank()); setFile(null); setError(''); e.target.reset(); load(); } catch (err) { setError(errorText(err)); }
  };
  const addCat = async () => { if (!newCat.trim()) return; try { const r = await api.post('/expense-categories', { name: newCat.trim() }); setNewCat(''); await loadCats(); setForm((f) => ({ ...f, expense_category_id: r.data.id })); } catch (err) { setError(errorText(err)); } };
  const voidIt = async (x) => { const reason = await promptBox(`Void ${naira(x.amount)} (${x.category?.name})? Reason:`); if (reason) try { await api.post(`/expenses/${x.id}/void`, { reason }); load(); } catch (err) { setError(errorText(err)); } };
  const openFile = async (x) => { const r = await api.get(`/expenses/${x.id}/attachment`, { responseType: 'blob' }); window.open(URL.createObjectURL(r.data), '_blank'); };
  const total = rows.filter((x) => !x.voided_at).reduce((s, x) => s + Number(x.amount), 0);

  return (
    <div className="space-y-3">
      <div><h1 className="text-xl font-semibold">Expenses</h1><p className="text-sm text-slate-500">Recorded for {getBranch()?.name || 'this branch'} only.</p></div>
      <form onSubmit={save} className="card grid gap-3 sm:grid-cols-2">
        {error && <p className="col-span-full text-sm text-red-700">{error}</p>}
        <label className="block text-sm">Category
          <select className="input mt-1" value={form.expense_category_id} onChange={(e) => setForm({ ...form, expense_category_id: e.target.value })} required>
            <option value="">Choose…</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <span className="mt-1 flex gap-1"><input className="input py-1" placeholder="Add a new category" value={newCat} onChange={(e) => setNewCat(e.target.value)} /><button type="button" className="btn-ghost" onClick={addCat}>Add</button></span>
        </label>
        <Field label="Amount (NGN)" type="number" min="0" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
        <Field label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <Field label="Date" type="date" max={today()} value={form.spent_on} onChange={(e) => setForm({ ...form, spent_on: e.target.value })} required />
        <label className="block text-sm">Paid by<select className="input mt-1" value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })}><option value="cash">Cash</option><option value="transfer">Bank transfer</option><option value="card">Card</option></select></label>
        {form.payment_method === 'cash' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.from_till} onChange={(e) => setForm({ ...form, from_till: e.target.checked })} /> Paid from my open till (records a cash-out on my shift)</label>}
        <Field label="Reference (optional)" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
        <label className="block text-sm">Receipt (optional)<input className="input mt-1" type="file" accept=".jpg,.jpeg,.png,.pdf" onChange={(e) => setFile(e.target.files[0])} /></label>
        <button className="btn self-end">Record expense</button>
      </form>

      <div className="flex flex-wrap items-end gap-2 text-sm">
        <Field label="From" type="date" value={filter.from} onChange={(e) => setFilter({ ...filter, from: e.target.value })} />
        <Field label="To" type="date" value={filter.to} onChange={(e) => setFilter({ ...filter, to: e.target.value })} />
        <label className="block">Category<select className="input mt-1" value={filter.category_id} onChange={(e) => setFilter({ ...filter, category_id: e.target.value })}><option value="">All</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="flex items-center gap-1 pb-2"><input type="checkbox" checked={filter.with_voided} onChange={(e) => setFilter({ ...filter, with_voided: e.target.checked })} /> Show voided</label>
        <p className="ml-auto pb-2 font-semibold">Shown total: {naira(total)}</p>
      </div>
      <Table rows={rows} cols={[
        ['Date', (x) => x.spent_on?.slice(0, 10)], ['Category', (x) => x.category?.name || x.category], ['Description', (x) => x.description],
        ['Paid by', (x) => x.payment_method], ['Amount', (x) => <span className={x.voided_at ? 'text-slate-400 line-through' : ''}>{naira(x.amount)}</span>],
        ['By', (x) => x.user?.name],
        ['', (x) => (
          <div className="flex gap-1">
            {x.attachment && <button className="btn-ghost" onClick={() => openFile(x)}>Receipt</button>}
            {x.voided_at ? <span className="text-xs text-red-700">Voided: {x.void_reason}</span> : canVoid && <button className="btn-ghost" onClick={() => voidIt(x)}>Void</button>}
          </div>
        )],
      ]} />
    </div>
  );
}
