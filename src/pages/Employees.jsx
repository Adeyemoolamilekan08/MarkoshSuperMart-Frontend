import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api, errorText, getUser } from '../api';
import { Field, Modal, Table, alertBox, confirmBox } from '../ui';

// Role = what the person may do. Branches = where they may do it. They are chosen separately.
export default function Employees() {
  const me = getUser();
  const [data, setData] = useState({ users: [], activity: [] });
  const [roles, setRoles] = useState([]);
  const [branches, setBranches] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const load = () => api.get('/users').then((r) => setData(r.data));
  useEffect(() => {
    load();
    api.get('/roles').then((r) => setRoles(r.data.roles));
    api.get('/branches').then((r) => setBranches(r.data)).catch(() => {});
  }, []);
  const update = async (u, body) => { try { await api.put(`/users/${u.id}`, body); load(); } catch (e) { alertBox(errorText(e)); } };

  const save = async (e) => {
    e.preventDefault();
    try {
      const body = { ...form };
      if (form.id) { delete body.email; if (!body.password) delete body.password; }
      form.id ? await api.put(`/users/${form.id}`, body) : await api.post('/users', body);
      setForm(null); setError(''); load();
    } catch (err) { setError(errorText(err)); }
  };
  const toggleBranch = (id) => setForm((f) => ({ ...f, branch_ids: f.branch_ids.includes(id) ? f.branch_ids.filter((b) => b !== id) : [...f.branch_ids, id] }));
  const isOwnerRole = form?.role === 'owner';

  return (
    <div className="space-y-4">
      <div className="flex justify-between"><h1 className="text-xl font-semibold">Employees</h1><button className="btn" onClick={() => setForm({ name: '', email: '', password: '', role: 'cashier', branch_ids: [] })}><Plus size={16} /> Add</button></div>
      <Table rows={data.users} cols={[
        ['Name', (u) => u.name], ['Email', (u) => u.email], ['Role', (u) => u.role_label || u.role],
        ['Branches', (u) => (u.role === 'owner' ? 'All branches' : u.branches?.map((b) => b.name).join(', ') || 'None')],
        ['Status', (u) => (u.active ? 'Active' : 'Deactivated')],
        ['', (u) => (
          <div className="flex gap-1">
            <button className="btn-ghost" onClick={() => setForm({ id: u.id, name: u.name, email: u.email, password: '', role: u.role, branch_ids: u.branch_ids ?? [] })}>Edit</button>
            {u.id !== me.id && u.two_factor && <button className="btn-ghost" onClick={async () => await confirmBox(`Switch off two-factor login for ${u.name}? They will be signed out and can set it up again.`) && api.post(`/users/${u.id}/two-factor/reset`).then(load).catch((e) => alertBox(errorText(e)))}>Reset 2FA</button>}
            {u.id !== me.id && <button className="btn-ghost" onClick={() => update(u, { active: !u.active })}>{u.active ? 'Deactivate' : 'Activate'}</button>}
          </div>
        )],
      ]} />
      <h2 className="font-semibold">Audit trail</h2>
      <Table rows={data.activity} cols={[
        ['When', (a) => new Date(a.created_at).toLocaleString('en-NG')], ['User', (a) => a.user?.name], ['Branch', (a) => a.branch?.code ?? '-'],
        ['Action', (a) => a.action], ['Detail', (a) => a.detail],
        ['Change', (a) => (a.old_values || a.new_values ? <span className="text-xs text-slate-500">{JSON.stringify(a.old_values)} to {JSON.stringify(a.new_values)}</span> : '')],
      ]} />
      {form && (
        <Modal title={form.id ? 'Edit employee' : 'New employee'} onClose={() => { setForm(null); setError(''); }}>
          <form onSubmit={save} className="space-y-3">
            {error && <p className="text-sm text-red-700">{error}</p>}
            <Field label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            <Field label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required disabled={!!form.id} />
            <Field label={form.id ? 'New password (leave empty to keep)' : 'Password'} type="password" minLength="8" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required={!form.id} />
            <label className="block text-sm">Role (what they can do)
              <select className="input mt-1" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} disabled={form.id === me.id}>
                {roles.map((r) => <option key={r.name} value={r.name}>{r.label}</option>)}
              </select>
            </label>
            <fieldset className="text-sm">
              <legend>Branches (where they can do it)</legend>
              {isOwnerRole ? <p className="text-slate-500">The owner can access all branches.</p> : branches.filter((b) => b.is_active || form.branch_ids.includes(b.id)).map((b) => (
                <label key={b.id} className="mt-1 flex items-center gap-2"><input type="checkbox" checked={form.branch_ids.includes(b.id)} onChange={() => toggleBranch(b.id)} /> {b.name}</label>
              ))}
            </fieldset>
            <button className="btn w-full">Save</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
