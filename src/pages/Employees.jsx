import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api, errorText, getUser } from '../api';
import { Field, Modal, Table } from '../ui';

export default function Employees() {
  const me = getUser();
  const [data, setData] = useState({ users: [], activity: [] });
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const load = () => api.get('/users').then((r) => setData(r.data));
  useEffect(() => { load(); }, []);
  const update = async (u, body) => { try { await api.put(`/users/${u.id}`, body); load(); } catch (e) { window.alert(errorText(e)); } };

  const save = async (e) => {
    e.preventDefault();
    try { await api.post('/users', form); setForm(null); setError(''); load(); } catch (err) { setError(errorText(err)); }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between"><h1 className="text-xl font-semibold">Employees</h1><button className="btn" onClick={() => setForm({ name: '', email: '', password: '', role: 'cashier' })}><Plus size={16} /> Add</button></div>
      <Table rows={data.users} cols={[
        ['Name', (u) => u.name], ['Email', (u) => u.email], ['Role', (u) => u.role], ['Status', (u) => (u.active ? 'Active' : 'Deactivated')],
        ['', (u) => u.id !== me.id && (
          <div className="flex gap-1">
            <button className="btn-ghost" onClick={() => update(u, { active: !u.active })}>{u.active ? 'Deactivate' : 'Activate'}</button>
            <button className="btn-ghost" onClick={() => { const p = window.prompt('New password (min 8 characters):'); if (p) update(u, { password: p }); }}>Reset password</button>
          </div>
        )],
      ]} />
      <h2 className="font-semibold">Recent activity</h2>
      <Table rows={data.activity} cols={[['When', (a) => new Date(a.created_at).toLocaleString('en-NG')], ['User', (a) => a.user?.name], ['Action', (a) => a.action], ['Detail', (a) => a.detail]]} />
      {form && (
        <Modal title="New employee" onClose={() => setForm(null)}>
          <form onSubmit={save} className="space-y-3">
            {error && <p className="text-sm text-red-700">{error}</p>}
            <Field label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            <Field label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            <Field label="Password" type="password" minLength="8" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
            <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><option value="cashier">Cashier</option><option value="manager">Manager</option><option value="owner">Owner</option></select>
            <button className="btn w-full">Create account</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
