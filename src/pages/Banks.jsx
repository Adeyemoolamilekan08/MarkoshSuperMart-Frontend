import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api, errorText } from '../api';
import { Field, Modal, PageHead, Table } from '../ui';

/** Bank accounts that receive transfers for the branch you are working in. The till offers only the active ones. */
export default function Banks() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const load = () => api.get('/bank-accounts').then((r) => setRows(r.data));
  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault();
    try {
      form.id ? await api.put(`/bank-accounts/${form.id}`, form) : await api.post('/bank-accounts', form);
      setForm(null); setError(''); load();
    } catch (err) { setError(errorText(err)); }
  };
  const toggle = (b) => api.put(`/bank-accounts/${b.id}`, { ...b, is_active: !b.is_active }).then(load).catch((err) => setError(errorText(err)));
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div>
      <PageHead title="Bank accounts" sub="Accounts this branch receives transfers into. At the till, a bank transfer must say which one was paid.">
        <button className="btn" onClick={() => { setError(''); setForm({ bank_name: '', account_name: '', account_number: '' }); }}><Plus size={16} /> Add bank account</button>
      </PageHead>
      {error && !form && <p className="notice notice-bad mb-3">{error}</p>}
      <Table rows={rows} empty="No bank account yet. Until one is added, cashiers are not asked which bank received a transfer." cols={[
        ['Bank', (b) => <span className={b.is_active ? 'font-medium' : 'text-slate-400 line-through'}>{b.bank_name}</span>],
        ['Account name', (b) => b.account_name],
        ['Account number', (b) => <span className="tabular-nums">{b.account_number}</span>],
        ['Status', (b) => <span className={`rounded px-2 py-0.5 text-xs ${b.is_active ? 'bg-teal-50 text-teal-800' : 'bg-slate-100 text-slate-500'}`}>{b.is_active ? 'In use' : 'Switched off'}</span>],
        ['', (b) => <div className="flex justify-end gap-1"><button className="btn-ghost" onClick={() => { setError(''); setForm(b); }}>Edit</button><button className="btn-ghost" onClick={() => toggle(b)}>{b.is_active ? 'Switch off' : 'Switch on'}</button></div>],
      ]} />
      {form && (
        <Modal title={form.id ? 'Edit bank account' : 'New bank account'} onClose={() => setForm(null)}>
          <form onSubmit={save} className="space-y-3">
            {error && <p className="notice notice-bad">{error}</p>}
            <Field label="Bank name" placeholder="GTBank, Opay, Moniepoint..." value={form.bank_name} onChange={set('bank_name')} required maxLength={100} />
            <Field label="Account name" value={form.account_name} onChange={set('account_name')} required maxLength={150} />
            <Field label="Account number" inputMode="numeric" pattern="[0-9]{10}" title="10 digits" value={form.account_number} onChange={set('account_number')} required maxLength={10} />
            <button className="btn w-full">Save</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
