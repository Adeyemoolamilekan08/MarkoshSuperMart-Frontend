import { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { api, errorText, getUser } from '../api';
import { Table } from '../ui';

// period: the report can be grouped by day, week or month. owner: only users with all-branch access.
const types = {
  sales: { label: 'Sales (daily / weekly / monthly)', period: true },
  profit: { label: 'Profit and loss (daily / weekly / monthly)', period: true },
  payments: { label: 'Payment methods' },
  banks: { label: 'Bank transfers by account' },
  discounts: { label: 'Discounts given' },
  expenses: { label: 'Expenses by category' },
  cashiers: { label: 'Cashier performance' },
  inventory: { label: 'Branch inventory (stock now)', noDates: true },
  stock: { label: 'Stock movement' },
  products: { label: 'Best and slow-moving products' },
  purchases: { label: 'Purchase history' },
  shifts: { label: 'Cash shifts and variances' },
  comparison: { label: 'Branch comparison', owner: true },
  sync: { label: 'Offline sync health' },
};
const iso = (d) => d.toISOString().slice(0, 10);
// Columns that are sums are totalled; everything else (averages, percentages, names, ids) is not.
const noTotal = /pct|average|avg|price|cost$|min_stock|id$|^po$|quantity$|previous|new_qty|available|status|expired/;

export default function Reports() {
  const user = getUser();
  const [type, setType] = useState('sales');
  const [period, setPeriod] = useState('day');
  const [from, setFrom] = useState(iso(new Date(Date.now() - 29 * 864e5)));
  const [to, setTo] = useState(iso(new Date()));
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const params = { from, to, period };
  const cfg = types[type];

  useEffect(() => {
    setError('');
    let stale = false; // an older, slower answer must never replace the report now selected
    api.get(`/reports/${type}`, { params }).then((r) => { if (!stale) setRows(r.data); }).catch((e) => { if (!stale) { setRows([]); setError(errorText(e)); } });
    return () => { stale = true; };
  }, [type, period, from, to]);

  const csv = async () => {
    const { data } = await api.get(`/reports/${type}`, { params: { ...params, format: 'csv' }, responseType: 'blob' });
    Object.assign(document.createElement('a'), { href: URL.createObjectURL(data), download: `${type}-report.csv` }).click();
  };

  const keys = rows[0] ? Object.keys(rows[0]) : [];
  const totals = {};
  keys.forEach((k) => {
    if (noTotal.test(k) || !rows.every((r) => r[k] === null || r[k] === '' || (!isNaN(Number(r[k])) && typeof r[k] !== 'boolean'))) return;
    totals[k] = Math.round(rows.reduce((a, r) => a + Number(r[k] || 0), 0) * 100) / 100;
  });
  const hasTotals = Object.keys(totals).length > 0 && rows.length > 1 && type !== 'comparison';
  const body = hasTotals ? [...rows, Object.fromEntries(keys.map((k, i) => [k, i === 0 ? 'TOTAL' : totals[k] ?? '']))] : rows;
  const cols = keys.length ? keys.map((k) => [k.replace(/_/g, ' '), (r) => r[k]]) : [['No data', () => '']];

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold">Reports</h1>
      <div className="flex flex-wrap gap-2 print:hidden">
        <select className="input w-auto" value={type} onChange={(e) => setType(e.target.value)}>
          {Object.entries(types).filter(([, v]) => !v.owner || user?.all_branches).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        {cfg.period && <select className="input w-auto" value={period} onChange={(e) => setPeriod(e.target.value)}><option value="day">By day</option><option value="week">By week</option><option value="month">By month</option></select>}
        {!cfg.noDates && <><input className="input w-auto" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /><input className="input w-auto" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></>}
        <button className="btn-ghost" onClick={csv}><Download size={14} /> CSV</button>
        <button className="btn-ghost" onClick={() => window.print()}><Printer size={14} /> Print</button>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="print-area">
        <h2 className="mb-2 hidden font-semibold print:block">{cfg.label}{cfg.noDates ? '' : `: ${from} to ${to}`}</h2>
        <Table rows={body} cols={cols} empty="No data for this period." />
      </div>
    </div>
  );
}
