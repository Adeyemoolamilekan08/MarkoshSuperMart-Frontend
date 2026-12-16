import { useEffect, useState } from 'react';
import { api, errorText } from '../api';
import { Field } from '../ui';

const fields = [['store_name', 'Supermarket name'], ['store_address', 'Business address'], ['store_phone', 'Phone number'], ['receipt_footer', 'Receipt footer'], ['expiry_alert_days', 'Warn about expiry this many days ahead (default 30)']];

export default function Settings() {
  const [form, setForm] = useState({});
  const [msg, setMsg] = useState('');
  useEffect(() => { api.get('/settings').then((r) => setForm(r.data)); }, []);

  const save = async (e) => {
    e.preventDefault();
    try { const { data } = await api.put('/settings', form); localStorage.setItem('settings', JSON.stringify(data)); setMsg('Saved.'); }
    catch (err) { setMsg(errorText(err)); }
  };

  return (
    <form onSubmit={save} className="card max-w-lg space-y-3">
      <h1 className="text-xl font-semibold">Business settings</h1>
      {fields.map(([k, label]) => <Field key={k} label={label} value={form[k] ?? ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />)}
      {msg && <p className="text-sm text-slate-600">{msg}</p>}
      <button className="btn">Save settings</button>
    </form>
  );
}
