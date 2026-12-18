import { useEffect, useState } from 'react';
import { api, errorText } from '../api';
import { Field } from '../ui';

const fields = [['store_name', 'Supermarket name'], ['store_address', 'Business address'], ['store_phone', 'Phone number'], ['receipt_footer', 'Receipt footer'], ['expiry_alert_days', 'Warn about expiry this many days ahead (default 30)'], ['max_manual_discount_percent', 'Largest hand-entered discount a manager can give, % of a line (default 20)'], ['require_shift', 'Cashiers must open a cash shift before selling: 1 = yes, 0 = no (blank = server default)'], ['require_payment_reference', 'Cashiers must enter a reference for transfer and card payments: 1 = yes, 0 = no (default no)'], ['price_change_approval', 'Managers must get owner approval for selling price changes: 1 = yes, 0 = no (default no)'], ['reorder_cover_days', 'Reorder suggestions: days of selling to stock up for (default 14)'], ['default_commission_rate', 'Default commission % on net sales when no target is set (default 0)'], ['daily_summary', 'Email the owner a summary every night at 9:30 pm: 1 = yes, 0 = no (needs mail set up on the server)'], ['summary_recipients', 'Who receives it: email addresses separated by commas (blank = the owners)'], ['loyalty_enabled', 'Loyalty points: 1 = on, 0 = off (default off)'], ['loyalty_earn_per', 'Customer earns 1 point for every this many naira paid (default 100)'], ['loyalty_point_value', 'Each point is worth this many naira when used (default 1)']];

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
