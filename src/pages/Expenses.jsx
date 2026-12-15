import { useEffect, useState } from 'react';
import { api, errorText, naira } from '../api';
import { Field, Table } from '../ui';

const blank = { category: 'Electricity', description: '', amount: '', spent_on: new Date().toISOString().slice(0, 10) };
const categories = ['Electricity', 'Transportation', 'Cleaning', 'Maintenance', 'Rent', 'Staff', 'Other'];

export default function Expenses() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(blank);
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const load = () => api.get('/expenses').then((r) => setRows(r.data.data));
  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault();
    const body = new FormData();
    Object.entries(form).forEach(([k, v]) => body.append(k, v));
    if (file) body.append('attachment', file);
    try { await api.post('/expenses', body); setForm(blank); setFile(null); setError(''); e.target.reset(); load(); } catch (err) { setError(errorText(err)); }
  };

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold">Expenses</h1>
      <form onSubmit={save} className="card grid gap-3 sm:grid-cols-2">
        {error && <p className="col-span-full text-sm text-red-700">{error}</p>}
        <label className="block text-sm">Category<select className="input mt-1" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
        <Field label="Amount (NGN)" type="number" min="0" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
        <Field label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <Field label="Date" type="date" value={form.spent_on} onChange={(e) => setForm({ ...form, spent_on: e.target.value })} required />
        <label className="block text-sm">Attachment (optional)<input className="input mt-1" type="file" accept=".jpg,.jpeg,.png,.pdf" onChange={(e) => setFile(e.target.files[0])} /></label>
        <button className="btn self-end">Record expense</button>
      </form>
      <Table rows={rows} cols={[['Date', (x) => x.spent_on], ['Category', (x) => x.category], ['Description', (x) => x.description], ['Amount', (x) => naira(x.amount)], ['File', (x) => (x.attachment ? 'Attached' : '')]]} />
    </div>
  );
}
