import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api, errorText, naira } from '../api';
import { Field, Modal, Table } from '../ui';

export default function Suppliers() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const load = () => api.get('/suppliers').then((r) => setRows(r.data));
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
        ['Name', (s) => s.name], ['Phone', (s) => s.phone], ['Email', (s) => s.email], ['Address', (s) => s.address],
        ['Outstanding', (s) => naira((s.total_amount || 0) - (s.paid_amount || 0))],
        ['', (s) => <button className="btn-ghost" onClick={() => setForm(s)}>Edit</button>],
      ]} />
      {form && (
        <Modal title={form.id ? 'Edit supplier' : 'New supplier'} onClose={() => setForm(null)}>
          <form onSubmit={save} className="space-y-3">
            {error && <p className="text-sm text-red-700">{error}</p>}
            <Field label="Name" value={form.name} onChange={set('name')} required />
            <Field label="Phone" value={form.phone ?? ''} onChange={set('phone')} />
            <Field label="Email" type="email" value={form.email ?? ''} onChange={set('email')} />
            <Field label="Address" value={form.address ?? ''} onChange={set('address')} />
            <button className="btn w-full">Save</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
