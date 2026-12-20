import { useEffect, useState } from 'react';
import { api, errorText, naira } from '../api';
import { Table, promptBox } from '../ui';

const badge = { pending: 'bg-amber-100 text-amber-800', confirmed: 'bg-emerald-100 text-emerald-800', not_received: 'bg-red-100 text-red-800' };
const today = () => new Date().toISOString().slice(0, 10);

/** Tick transfer and card payments off against the bank or POS-terminal statement. */
export default function Payments() {
  const [date, setDate] = useState(today());
  const [status, setStatus] = useState('pending');
  const [data, setData] = useState({ summary: [], sales: [] });
  const [picked, setPicked] = useState({});
  const [error, setError] = useState('');

  const load = () => api.get('/payments/reconciliation', { params: { date, status: status || undefined } }).then((r) => { setData(r.data); setPicked({}); }).catch((e) => setError(errorText(e)));
  useEffect(() => { load(); }, [date, status]);

  const ids = Object.keys(picked).filter((k) => picked[k]).map(Number);
  const send = async (st) => {
    const note = st === 'not_received' ? await promptBox('What did you find? (required)') : await promptBox('Note (optional)') || undefined;
    if (st === 'not_received' && !note) return;
    try { setError(''); await api.post('/payments/confirm', { sale_ids: ids, status: st, note }); load(); } catch (e) { setError(errorText(e)); }
  };
  const sum = (m, s) => data.summary.filter((x) => x.payment_method === m && x.payment_status === s).reduce((a, x) => a + Number(x.amount), 0);

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold">Transfer and card payments</h1>
      <p className="text-sm text-slate-500">Compare each line with your bank or POS-terminal statement, then confirm it. Cash is not listed here; it is checked when the shift closes.</p>
      <div className="flex flex-wrap gap-2">
        <input className="input w-auto" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All</option><option value="pending">Waiting to be checked</option><option value="confirmed">Confirmed</option><option value="not_received">Not received</option></select>
        <button className="btn" disabled={!ids.length} onClick={() => send('confirmed')}>Confirm selected ({ids.length})</button>
        <button className="btn-ghost" disabled={!ids.length} onClick={() => send('not_received')}>Mark not received</button>
      </div>
      <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        {['transfer', 'card'].map((m) => <div key={m} className="card"><p className="text-xs capitalize text-slate-500">{m}</p><p>Confirmed {naira(sum(m, 'confirmed'))}</p><p className="text-amber-700">Waiting {naira(sum(m, 'pending'))}</p><p className="text-red-700">Not received {naira(sum(m, 'not_received'))}</p></div>)}
      </div>
      {(data.banks || []).length > 0 && (() => {
        const byBank = {};
        data.banks.forEach((r) => { (byBank[r.bank] ||= { confirmed: 0, pending: 0, not_received: 0 })[r.payment_status] += Number(r.amount); });
        return (
          <div>
            <h2 className="mb-2">Transfers by bank account</h2>
            <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(byBank).map(([bank, v]) => <div key={bank} className="card"><p className="font-medium">{bank}</p><p className="text-slate-600">Confirmed {naira(v.confirmed)}</p><p className="text-amber-700">Waiting {naira(v.pending)}</p><p className="text-red-700">Not received {naira(v.not_received)}</p></div>)}
            </div>
          </div>
        );
      })()}
      {error && <p className="text-sm text-red-700">{error}</p>}
      <Table rows={data.sales} empty="Nothing to check for this day." cols={[
        ['', (s) => <input type="checkbox" checked={!!picked[s.id]} onChange={(e) => setPicked({ ...picked, [s.id]: e.target.checked })} />],
        ['Time', (s) => new Date(s.sold_at).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })], ['Receipt', (s) => s.receipt_no], ['Cashier', (s) => s.user?.name],
        ['Method', (s) => s.payment_method], ['Bank', (s) => s.payment_method === 'transfer' ? (s.bank_account ? `${s.bank_account.bank_name} ${s.bank_account.account_number.slice(-4)}` : <span className="text-slate-400">none</span>) : ''], ['Reference', (s) => s.payment_reference || <span className="text-slate-400">none</span>], ['Amount', (s) => naira(s.total)],
        ['Status', (s) => <span className={`rounded px-2 py-0.5 text-xs ${badge[s.payment_status]}`}>{s.payment_status.replace('_', ' ')}</span>],
        ['Note', (s) => s.payment_note || (s.needs_review ? s.review_note : '')],
      ]} />
    </div>
  );
}
