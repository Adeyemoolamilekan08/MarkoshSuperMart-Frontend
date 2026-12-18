import { useEffect, useState } from 'react';
import { api, can, errorText, getBranch, naira } from '../api';

const iso = (d) => d.toISOString().slice(0, 10);
const first = () => { const d = new Date(); d.setDate(1); return iso(d); };

// Profit and loss. Revenue is what came in; profit is what is left after the cost of goods, expenses and stock losses.
export default function Finance() {
  const [from, setFrom] = useState(first());
  const [to, setTo] = useState(iso(new Date()));
  const [s, setS] = useState(null);
  const [daily, setDaily] = useState([]);
  const [cmp, setCmp] = useState(null);
  const [error, setError] = useState('');
  const owner = can('discount.override_limit');

  useEffect(() => {
    setError('');
    api.get('/finance/summary', { params: { from, to } }).then((r) => setS(r.data)).catch((e) => setError(errorText(e)));
    api.get('/finance/daily', { params: { from, to } }).then((r) => setDaily(r.data)).catch(() => setDaily([]));
    if (owner) api.get('/finance/branches', { params: { from, to } }).then((r) => setCmp(r.data)).catch(() => setCmp(null));
  }, [from, to]);

  const lines = s && [
    ['Sales (after discounts)', s.sales_total, ''], ['Refunds paid back', -s.refunds, 'neg'], ['Net sales', s.net_sales, 'bold'],
    ['Cost of goods sold', -s.cost_of_goods, 'neg'], ['Gross profit', s.gross_profit, 'bold', `${s.gross_margin_pct}% margin`],
    ['Expenses', -s.expenses, 'neg'], ['Stock losses (damaged, expired, counted short)', -s.stock_losses, 'neg'], ['Net profit', s.net_profit, 'bold', `${s.net_margin_pct}% margin`],
  ];

  return (
    <div className="space-y-4">
      <div><h1 className="text-xl font-semibold">Profit and loss</h1><p className="text-sm text-slate-500">{s?.scope === 'all' ? 'All branches' : getBranch()?.name}</p></div>
      <div className="flex gap-2"><input className="input w-auto" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /><input className="input w-auto" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {s && (
        <div className="card space-y-1 text-sm">
          {lines.map(([l, v, k, note]) => (
            <p key={l} className={`flex justify-between ${k === 'bold' ? 'border-t border-slate-200 pt-1 font-semibold' : ''}`}>
              <span>{l}{note && <span className="ml-2 text-xs font-normal text-slate-400">{note}</span>}</span><span className={v < 0 ? 'text-red-700' : ''}>{naira(v)}</span>
            </p>
          ))}
          <p className="pt-2 text-xs text-slate-400">Discounts given: {naira(s.discounts)} (already taken off the sales). Buying stock is not an expense: it counts as cost of goods when it sells.</p>
        </div>
      )}
      {cmp && (
        <div className="card overflow-x-auto p-0">
          <h2 className="px-3 pt-3 text-sm font-semibold">Branches side by side</h2>
          <table className="w-full text-left text-sm">
            <thead className="text-xs font-medium text-slate-500"><tr>{['Branch', 'Net sales', 'Cost of goods', 'Gross profit', 'Expenses', 'Stock losses', 'Net profit'].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
            <tbody>
              {[...cmp.branches, { id: 'total', name: 'Company total', ...cmp.total }].map((b) => (
                <tr key={b.id} className={`border-t border-slate-100 ${b.id === 'total' ? 'font-semibold' : ''}`}>
                  <td className="px-3 py-2">{b.name}</td><td className="px-3 py-2">{naira(b.net_sales)}</td><td className="px-3 py-2">{naira(b.cost_of_goods)}</td>
                  <td className="px-3 py-2">{naira(b.gross_profit)}</td><td className="px-3 py-2">{naira(b.expenses)}</td><td className="px-3 py-2">{naira(b.stock_losses)}</td><td className="px-3 py-2">{naira(b.net_profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="card overflow-x-auto p-0">
        <h2 className="px-3 pt-3 text-sm font-semibold">Day by day</h2>
        <table className="w-full text-left text-sm">
          <thead className="text-xs font-medium text-slate-500"><tr>{['Day', 'Net sales', 'Gross profit', 'Expenses', 'Stock losses', 'Net profit'].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
          <tbody>
            {daily.map((d) => <tr key={d.day} className="border-t border-slate-100"><td className="px-3 py-2">{d.day}</td><td className="px-3 py-2">{naira(d.net_sales)}</td><td className="px-3 py-2">{naira(d.gross_profit)}</td><td className="px-3 py-2">{naira(d.expenses)}</td><td className="px-3 py-2">{naira(d.stock_losses)}</td><td className="px-3 py-2 font-medium">{naira(d.net_profit)}</td></tr>)}
            {daily.length === 0 && <tr><td colSpan="6" className="px-3 py-6 text-center text-slate-400">No activity in this period.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
