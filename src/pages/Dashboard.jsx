import { useEffect, useState } from 'react';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, can, naira } from '../api';

const ranges = { Today: 0, '7 days': 6, '30 days': 29 };
const day = (offset) => new Date(Date.now() - offset * 864e5).toISOString().slice(0, 10);

export default function Dashboard() {
  const [range, setRange] = useState('Today');
  const [d, setD] = useState(null);
  const [alerts, setAlerts] = useState(null);

  useEffect(() => {
    api.get('/dashboard', { params: { from: day(ranges[range]), to: day(0) } }).then((r) => setD(r.data)).catch(() => setD(null));
  }, [range]);
  useEffect(() => { api.get('/alerts').then((r) => setAlerts(r.data)).catch(() => setAlerts(null)); }, []);

  if (!d) return <p className="text-sm text-slate-500">Loading dashboard (requires an internet connection)...</p>;

  const cards = [
    ['Sales', d.sales_count], ['Revenue', naira(d.revenue)], ['Gross profit', naira(d.gross_profit)],
    ['Expenses', naira(d.expenses)], ['Net profit', naira(d.net_profit)], ['Products on sale', `${d.products} (${d.stock_units} units)`], ['Stock value (at cost)', naira(d.stock_value)],
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <select className="input w-auto" value={range} onChange={(e) => setRange(e.target.value)}>
          {Object.keys(ranges).map((r) => <option key={r}>{r}</option>)}
        </select>
      </div>
      {d.scope === 'all' && d.branches && (
        <div className="card overflow-x-auto p-0">
          <h2 className="px-3 pt-3 text-sm font-semibold">All branches</h2>
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-500"><tr>{['Branch', 'Sales', 'Revenue', 'Gross profit', 'Expenses', 'Net profit'].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
            <tbody>
              {d.branches.map((b) => (
                <tr key={b.id} className="border-t border-slate-100">
                  <td className="px-3 py-2">{b.name}{!b.is_active && ' (inactive)'}</td><td className="px-3 py-2">{b.sales_count}</td>
                  <td className="px-3 py-2">{naira(b.revenue)}</td><td className="px-3 py-2">{naira(b.gross_profit)}</td>
                  <td className="px-3 py-2">{naira(b.expenses)}</td><td className="px-3 py-2 font-medium">{naira(b.net_profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {d.needs_review > 0 && <p className="rounded bg-amber-50 p-3 text-sm text-amber-800">{d.needs_review} offline sale(s) had stock conflicts and need review in Sales.</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {cards.map(([label, value]) => <div key={label} className="card"><p className="text-xs text-slate-500">{label}</p><p className="text-lg font-semibold">{value}</p></div>)}
      </div>
      <div className="card h-64">
        <ResponsiveContainer>
          <LineChart data={d.chart.map((c) => ({ ...c, revenue: Number(c.revenue) }))}>
            <XAxis dataKey="day" fontSize={12} /><YAxis fontSize={12} /><Tooltip formatter={(v) => naira(v)} />
            <Line dataKey="revenue" stroke="#0f766e" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {alerts && (alerts.expired.length > 0 || alerts.expiring.length > 0) && (
        <div className="grid gap-3 md:grid-cols-2">
          {alerts.expired.length > 0 && <List title={`Expired stock (${alerts.expired.length})`} rows={alerts.expired.map((b) => [`${b.product}${b.branch ? ` (${b.branch})` : ''}`, `${b.qty_remaining} expired ${-b.days_left}d ago`])} />}
          {alerts.expiring.length > 0 && <List title={`Expiring in ${alerts.expiry_alert_days} days`} rows={alerts.expiring.map((b) => [`${b.product}${b.branch ? ` (${b.branch})` : ''}`, `${b.qty_remaining} · ${b.days_left}d left`])} />}
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-3">
        <List title="Low stock" rows={d.low_stock.map((p) => [p.name, `${p.quantity} left (min ${p.min_stock})`])} />
        <List title="Top products" rows={d.top_products.map((p) => [p.name, `${p.qty} sold`])} />
        <List title="Recent sales" rows={d.recent.map((s) => [`${s.receipt_no} (${s.user?.name})`, naira(s.total)])} />
      </div>
    </div>
  );
}

const List = ({ title, rows }) => (
  <div className="card">
    <h2 className="mb-2 text-sm font-semibold">{title}</h2>
    {rows.length === 0 && <p className="text-sm text-slate-400">Nothing to show.</p>}
    {rows.map(([a, b], i) => <div key={i} className="flex justify-between border-t border-slate-100 py-1.5 text-sm"><span className="truncate pr-2">{a}</span><span className="shrink-0 text-slate-500">{b}</span></div>)}
  </div>
);
