import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api, errorText, naira } from '../api';
import { Field, Modal, Table } from '../ui';

export default function Suppliers() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [statement, setStatement] = useState(null);
  const load = () => api.get('/suppliers', { params: { all: 1 } }).then((r) => setRows(r.data));
  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault();
    try { form.id ? await api.put(`/suppliers/${form.id}`, form) : await api.post('/suppliers', form); setForm(null); setError(''); load(); }
    catch (err) { setError(errorText(err)); }
  };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="space-y-3">
      <div className="flex justify-between"><h1 className="text-xl font-semibold">Suppliers</h1><button className="btn" onClick={() => setForm({ name: '' })}><Plus size={16} /> Add</button></div>
      <Table rows={rows} cols={[
        ['Name', (s) => <span className={s.is_active ? '' : 'text-slate-400 line-through'}>{s.name}</span>], ['Contact', (s) => [s.contact_person, s.phone].filter(Boolean).join(' · ')], ['Email', (s) => s.email],
        ['Owed (this branch)', (s) => naira((s.total_amount || 0) - (s.paid_amount || 0))],
        ['', (s) => <div className="flex gap-1"><button className="btn-ghost" onClick={() => api.get(`/suppliers/${s.id}/statement`).then((r) => setStatement(r.data))}>Statement</button><button className="btn-ghost" onClick={() => setForm(s)}>Edit</button></div>],
      ]} />
      {form && (
        <Modal title={form.id ? 'Edit supplier' : 'New supplier'} onClose={() => setForm(null)}>
          <form onSubmit={save} className="space-y-3">
            {error && <p className="text-sm text-red-700">{error}</p>}
            <Field label="Name" value={form.name} onChange={set('name')} required />
            <Field label="Contact person" value={form.contact_person ?? ''} onChange={set('contact_person')} />
            <Field label="Phone" value={form.phone ?? ''} onChange={set('phone')} />
            <Field label="Email" type="email" value={form.email ?? ''} onChange={set('email')} />
            <Field label="Address" value={form.address ?? ''} onChange={set('address')} />
            {form.id && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_active !== false} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Active (inactive suppliers cannot receive new orders)</label>}
            <button className="btn w-full">Save</button>
          </form>
        </Modal>
      )}
      {statement && (
        <Modal title={`${statement.supplier.name} - this branch`} onClose={() => setStatement(null)}>
          <p className="text-sm">Ordered {naira(statement.total_ordered)} · Paid {naira(statement.total_paid)} · <b>Owed {naira(statement.balance)}</b></p>
          <p className="text-sm font-semibold text-slate-700">Payments</p>
          {statement.payments.map((x) => <p key={x.id} className="flex justify-between text-sm"><span>{x.paid_on} · PO-{x.purchase_id} · {x.method}{x.reference ? ` (${x.reference})` : ''}</span><span>{naira(x.amount)}</span></p>)}
          {statement.payments.length === 0 && <p className="text-sm text-slate-400">No payments yet.</p>}
        </Modal>
      )}
    </div>
  );
}
