import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api, errorText } from '../api';
import { Field, Modal, Table, alertBox, confirmBox } from '../ui';

const blank = { code: '', name: '', state: '', address: '', phone: '', receipt_prefix: '', receipt_name: '' };

export default function Branches() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const load = () => api.get('/branches').then((r) => setRows(r.data));
  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault();
    try {
      form.id ? await api.put(`/branches/${form.id}`, form) : await api.post('/branches', form);
      setForm(null); setError(''); load();
    } catch (err) { setError(errorText(err)); }
  };
  const toggle = async (b) => {
    if (b.is_active && !await confirmBox(`Deactivate ${b.name}? Its staff will not be able to sign in or sell until it is active again. Its records are kept.`)) return;
    try { await api.put(`/branches/${b.id}`, { code: b.code, name: b.name, is_active: !b.is_active }); load(); } catch (err) { alertBox(errorText(err)); }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between"><h1 className="text-xl font-semibold">Branches</h1><button className="btn" onClick={() => setForm(blank)}><Plus size={16} /> Add branch</button></div>
      <Table rows={rows} cols={[
        ['Code', (b) => b.code], ['Name', (b) => b.name], ['State', (b) => b.state], ['Address', (b) => b.address], ['Staff', (b) => b.users_count],
        ['Status', (b) => (b.is_active ? 'Active' : 'Inactive')],
        ['', (b) => <div className="flex gap-1"><button className="btn-ghost" onClick={() => setForm(b)}>Edit</button><button className="btn-ghost" onClick={() => toggle(b)}>{b.is_active ? 'Deactivate' : 'Activate'}</button></div>],
      ]} />
      {form && (
        <Modal title={form.id ? 'Edit branch' : 'New branch'} onClose={() => { setForm(null); setError(''); }}>
          <form onSubmit={save} className="space-y-3">
            {error && <p className="text-sm text-red-700">{error}</p>}
            <Field label="Code (e.g. IBD)" maxLength="10" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
            <Field label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            <Field label="State" value={form.state ?? ''} onChange={(e) => setForm({ ...form, state: e.target.value })} />
            <Field label="Address (printed on receipts)" value={form.address ?? ''} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            <Field label="Name printed on receipts (for example Markosh Super Mart)" value={form.receipt_name ?? ''} onChange={(e) => setForm({ ...form, receipt_name: e.target.value })} />
            <Field label="Phone" value={form.phone ?? ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <button className="btn w-full">Save branch</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
