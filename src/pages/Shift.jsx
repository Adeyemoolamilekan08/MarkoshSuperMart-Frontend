import { useEffect, useState } from 'react';
import { api, can, errorText, getBranch, naira } from '../api';
import { Field, Modal, promptBox } from '../ui';

const when = (d) => (d ? new Date(d).toLocaleString('en-NG') : '');

// A shift is one cashier's session at the till: opening float, sales and cash refunds, then a count of the drawer.
export default function Shift() {
  const [cur, setCur] = useState(undefined); // undefined = loading, null = none open
  const [required, setRequired] = useState(true);
  const [history, setHistory] = useState([]);
  const [float, setFloat] = useState('');
  const [closing, setClosing] = useState(null);
  const [move, setMove] = useState(null);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const reviewer = can('shift.review');

  const load = () => {
    api.get('/shifts/current').then((r) => { setCur(r.data.shift); setRequired(r.data.required); });
    api.get('/shifts').then((r) => setHistory(r.data.data));
  };
  useEffect(() => { load(); }, []);
  const run = async (fn, done) => { setError(''); try { await fn(); done?.(); load(); } catch (e) { setError(errorText(e)); } };

  const s = cur?.summary;
  return (
    <div className="space-y-4">
      <div><h1 className="text-xl font-semibold">Cash shift</h1><p className="text-sm text-slate-500">{getBranch()?.name} till{required ? ' · a shift must be open to sell' : ''}</p></div>
      {error && !closing && !move && <p className="text-sm text-red-700">{error}</p>}

      {cur === null && (
        <form className="card flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => api.post('/shifts', { opening_float: Number(float) || 0 }), () => setFloat('')); }}>
          <Field label="Cash in the drawer to start (NGN)" type="number" min="0" step="0.01" value={float} onChange={(e) => setFloat(e.target.value)} required />
          <button className="btn">Open shift</button>
        </form>
      )}

      {cur && (
        <div className="card space-y-3">
          <p className="text-sm">Open since {when(cur.opened_at)} · float {naira(cur.opening_float)}</p>
          {s && (
            <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <Stat label="Sales" value={`${s.sales_count} · ${naira(s.sales_total)}`} />
              <Stat label="Cash" value={naira(s.by_method.cash)} /><Stat label="Transfer" value={naira(s.by_method.transfer)} /><Stat label="Card" value={naira(s.by_method.card)} />
              <Stat label="Refunds" value={naira(s.refunds_total)} /><Stat label="Pay-ins" value={naira(s.pay_ins)} /><Stat label="Pay-outs" value={naira(s.pay_outs)} />
              {s.expected_cash !== undefined && <Stat label="Cash expected" value={naira(s.expected_cash)} />}
            </div>
          )}
          <div className="flex gap-2">
            <button className="btn-ghost" onClick={() => setMove({ type: 'pay_in', amount: '', reason: '' })}>Cash in</button>
            <button className="btn-ghost" onClick={() => setMove({ type: 'pay_out', amount: '', reason: '' })}>Cash out</button>
            <button className="btn ml-auto" onClick={() => setClosing({ counted_cash: '', close_note: '' })}>Close shift</button>
          </div>
          {cur.movements?.length > 0 && cur.movements.map((m) => <p key={m.id} className="flex justify-between text-xs text-slate-500"><span>{m.type === 'pay_in' ? 'In' : 'Out'}: {m.reason}</span><span>{naira(m.amount)}</span></p>)}
        </div>
      )}

      <div className="card overflow-x-auto p-0">
        <h2 className="px-3 pt-3 text-sm font-semibold">{reviewer ? 'Shifts in this branch' : 'Your shifts'}</h2>
        <table className="w-full text-left text-sm">
          <thead className="text-xs font-medium text-slate-500"><tr>{['Opened', reviewer ? 'Cashier' : '', 'Closed', 'Counted', reviewer ? 'Expected' : '', reviewer ? 'Variance' : '', ''].filter((h, i) => h || i === 6).map((h, i) => <th key={i} className="px-3 py-2">{h}</th>)}</tr></thead>
          <tbody>
            {history.map((h) => (
              <tr key={h.id} className="border-t border-slate-100">
                <td className="px-3 py-2">{when(h.opened_at)}</td>
                {reviewer && <td className="px-3 py-2">{h.user?.name}</td>}
                <td className="px-3 py-2">{h.status === 'open' ? 'Open' : when(h.closed_at)}</td>
                <td className="px-3 py-2">{h.counted_cash != null ? naira(h.counted_cash) : ''}</td>
                {reviewer && <td className="px-3 py-2">{h.expected_cash != null ? naira(h.expected_cash) : ''}</td>}
                {reviewer && <td className={`px-3 py-2 font-medium ${h.variance < 0 ? 'text-red-700' : h.variance > 0 ? 'text-amber-700' : ''}`}>{h.variance != null ? naira(h.variance) : ''}</td>}
                <td className="space-x-1 px-3 py-2 text-right">
                  <button className="btn-ghost" onClick={() => api.get(`/shifts/${h.id}`).then((r) => setDetail(r.data))}>Details</button>
                  {reviewer && h.status === 'closed' && !h.reviewed_at && <button className="btn-ghost" onClick={() => run(async () => api.post(`/shifts/${h.id}/review`, { review_note: await promptBox('Note (optional)') || null }))}>Review</button>}
                  {h.reviewed_at && <span className="text-xs text-emerald-700">reviewed</span>}
                </td>
              </tr>
            ))}
            {history.length === 0 && <tr><td colSpan="7" className="px-3 py-6 text-center text-slate-400">No shifts yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {closing && (
        <Modal title="Close shift" onClose={() => { setClosing(null); setError(''); }}>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => api.post(`/shifts/${cur.id}/close`, { counted_cash: Number(closing.counted_cash), close_note: closing.close_note || null }), () => setClosing(null)); }}>
            <p className="text-sm text-slate-500">Count the cash in the drawer, including the float, and enter the total.</p>
            {error && <p className="text-sm text-red-700">{error}</p>}
            <Field label="Cash counted (NGN)" type="number" min="0" step="0.01" value={closing.counted_cash} onChange={(e) => setClosing({ ...closing, counted_cash: e.target.value })} required autoFocus />
            <Field label="Note (needed if the count is off)" value={closing.close_note} onChange={(e) => setClosing({ ...closing, close_note: e.target.value })} />
            <button className="btn w-full">Close shift</button>
          </form>
        </Modal>
      )}
      {move && (
        <Modal title={move.type === 'pay_in' ? 'Cash in' : 'Cash out'} onClose={() => { setMove(null); setError(''); }}>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => api.post(`/shifts/${cur.id}/movements`, { ...move, amount: Number(move.amount) }), () => setMove(null)); }}>
            {error && <p className="text-sm text-red-700">{error}</p>}
            <Field label="Amount (NGN)" type="number" min="0.01" step="0.01" value={move.amount} onChange={(e) => setMove({ ...move, amount: e.target.value })} required />
            <Field label="Reason" value={move.reason} onChange={(e) => setMove({ ...move, reason: e.target.value })} required />
            <button className="btn w-full">Save</button>
          </form>
        </Modal>
      )}
      {detail && (
        <Modal title={`Shift of ${detail.user?.name || ''}`} onClose={() => setDetail(null)}>
          <div className="print-area space-y-2">
          <button className="btn-ghost print:hidden" onClick={() => window.print()}>Print shift report</button>
          <p className="text-xs text-slate-500">{when(detail.opened_at)} → {detail.closed_at ? when(detail.closed_at) : 'open'}</p>
          {detail.summary && <div className="space-y-1 text-sm">
            {[['Float', detail.summary.opening_float], ['Cash sales', detail.summary.by_method.cash], ['Transfer sales', detail.summary.by_method.transfer], ['Card sales', detail.summary.by_method.card], ['Discounts given', detail.summary.discounts], ['Refunds', detail.summary.refunds_total], ['Pay-ins', detail.summary.pay_ins], ['Pay-outs', detail.summary.pay_outs], ...(detail.summary.expected_cash !== undefined ? [['Cash expected', detail.summary.expected_cash]] : [])]
              .map(([l, v]) => <p key={l} className="flex justify-between"><span>{l}</span><span>{naira(v)}</span></p>)}
          </div>}
          {detail.counted_cash != null && <p className="text-sm">Counted {naira(detail.counted_cash)}{detail.variance != null && ` · variance ${naira(detail.variance)}`}</p>}
          {detail.close_note && <p className="text-sm text-slate-600">Note: {detail.close_note}</p>}
          </div>
        </Modal>
      )}
    </div>
  );
}

const Stat = ({ label, value }) => <div className="rounded bg-slate-50 p-2"><p className="text-xs text-slate-500">{label}</p><p className="font-medium">{value}</p></div>;
