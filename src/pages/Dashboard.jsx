import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, can, naira } from '../api';
import { PageHead } from '../ui';

const ranges = { Today: 0, '7 days': 6, '30 days': 29 };
const day = (offset) => new Date(Date.now() - offset * 864e5).toISOString().slice(0, 10);

export default function Dashboard() {
  const [range, setRange] = useState('Today');
  const [d, setD] = useState(null);
  const [alerts, setAlerts] = useState(null);
  const [backup, setBackup] = useState(null);

  useEffect(() => {
    api.get('/dashboard', { params: { from: day(ranges[range]), to: day(0) } }).then((r) => setD(r.data)).catch(() => setD(null));
  }, [range]);
  useEffect(() => { if (can('system.manage')) api.get('/backups').then((r) => setBackup(r.data.status)).catch(() => {}); }, []);
  useEffect(() => { api.get('/alerts').then((r) => setAlerts(r.data)).catch(() => setAlerts(null)); }, []);

  if (!d) return <p className="text-sm text-slate-500">Loading dashboard (requires an internet connection)...</p>;

  const compact = (v) => new Intl.NumberFormat('en-NG', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
  // Profit leads; the rest are grouped by what they tell you so the page can be read top to bottom.
  const breakdown = [['Net sales (after refunds)', naira(d.revenue)], ['Cost of goods', naira(d.cost_of_goods)], ['Gross profit', naira(d.gross_profit)], ['Expenses', naira(d.expenses)], ['Stock losses', naira(d.stock_losses)]];
  const metrics = [['Sales', d.sales_count], ['Refunds', naira(d.refunds)], ['Discounts given', naira(d.discounts)], ['Products on sale', `${d.products} (${d.stock_units} units)`], ['Stock value (at cost)', naira(d.stock_value)]];

  return (
    <div className="space-y-5">
      <PageHead title="Dashboard" sub={d.scope === 'all' ? 'All branches' : undefined}>
        {backup?.stale && <Link to="/backups" className="notice notice-bad py-1.5">No recent database backup. Open Backups.</Link>}
        <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5" role="group" aria-label="Date range">
          {Object.keys(ranges).map((r) => (
            <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}
              className={`rounded-md px-3 py-1 text-sm font-medium transition-colors ${range === r ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{r}</button>
          ))}
        </div>
      </PageHead>

      {d.needs_review > 0 && <p className="notice notice-warn">{d.needs_review} offline sale(s) had conflicts (stock, price or shift) and need review in Sales.</p>}
      {d.rejected_syncs > 0 && <p className="notice notice-bad">{d.rejected_syncs} offline sale(s) were refused by the server and are not recorded. Open Sales to deal with them.</p>}

      <section className="card grid gap-0 p-0 lg:grid-cols-[minmax(0,20rem)_1fr]">
        <div className="border-b border-line p-5 lg:border-b-0 lg:border-r">
          <p className="text-sm text-slate-500">Net profit</p>
          <p className={`mt-1 text-3xl font-semibold tracking-tight ${Number(d.net_profit) < 0 ? 'text-red-700' : 'text-ink'}`}>{naira(d.net_profit)}</p>
          <dl className="mt-5 space-y-2 text-sm">
            {breakdown.map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-3"><dt className="text-slate-500">{k}</dt><dd className="font-medium">{v}</dd></div>)}
          </dl>
        </div>
        <div className="min-w-0 p-5">
          <h2>Net sales by day</h2>
          <div className="relative mt-3 h-56">
            {!d.chart.some((c) => Number(c.revenue) > 0) && <p className="absolute inset-0 z-10 flex items-center justify-center text-sm text-slate-400">No sales in this period.</p>}
            <ResponsiveContainer>
              <AreaChart data={d.chart.map((c) => ({ ...c, revenue: Number(c.revenue) }))} margin={{ top: 4, right: 4, left: -8, bottom: 0 }}>
                <defs><linearGradient id="rev" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0f766e" stopOpacity={0.14} /><stop offset="100%" stopColor="#0f766e" stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid vertical={false} stroke="#eef0f3" />
                <XAxis dataKey="day" fontSize={12} tickLine={false} axisLine={false} tick={{ fill: '#64748b' }} tickFormatter={(v) => String(v).slice(5)} minTickGap={24} />
                <YAxis fontSize={12} tickLine={false} axisLine={false} tick={{ fill: '#64748b' }} tickFormatter={compact} width={52} />
                <Tooltip formatter={(v) => naira(v)} contentStyle={{ borderRadius: 8, border: '1px solid #e5e7eb', boxShadow: 'none', fontSize: 13 }} cursor={{ stroke: '#cbd5e1' }} />
                <Area dataKey="revenue" stroke="#0f766e" strokeWidth={2} fill="url(#rev)" dot={false} activeDot={{ r: 4 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="card grid grid-cols-2 gap-px overflow-hidden bg-line p-0 sm:grid-cols-3 lg:grid-cols-5">
        {metrics.map(([label, value]) => <div key={label} className="bg-white px-4 py-3.5"><p className="text-xs text-slate-500">{label}</p><p className="mt-0.5 text-base font-semibold">{value}</p></div>)}
      </section>

      {d.scope === 'all' && d.branches && (
        <section>
          <h2 className="mb-2">All branches</h2>
          <div className="table-wrap">
            <table>
              <thead><tr>{['Branch', 'Sales', 'Net sales', 'Gross profit', 'Expenses', 'Net profit'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>
                {d.branches.map((b) => (
                  <tr key={b.id}>
                    <td className="font-medium">{b.name}{!b.is_active && ' (inactive)'}</td><td>{b.sales_count}</td>
                    <td>{naira(b.revenue)}</td><td>{naira(b.gross_profit)}</td>
                    <td>{naira(b.expenses)}</td><td className="font-semibold">{naira(b.net_profit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {alerts && (alerts.expired.length > 0 || alerts.expiring.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          {alerts.expired.length > 0 && <List tone="bad" title={`Expired stock (${alerts.expired.length})`} rows={alerts.expired.map((b) => [`${b.product}${b.branch ? ` (${b.branch})` : ''}`, `${b.qty_remaining} expired ${-b.days_left}d ago`])} />}
          {alerts.expiring.length > 0 && <List tone="warn" title={`Expiring in ${alerts.expiry_alert_days} days`} rows={alerts.expiring.map((b) => [`${b.product}${b.branch ? ` (${b.branch})` : ''}`, `${b.qty_remaining} · ${b.days_left}d left`])} />}
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        <List title="Low stock" rows={d.low_stock.map((p) => [p.name, `${p.quantity} left (min ${p.min_stock})`])} />
        <List title="Top products" rows={d.top_products.map((p) => [p.name, `${p.qty} sold`])} />
        <List title="Recent sales" rows={d.recent.map((s) => [`${s.receipt_no} (${s.user?.name})`, naira(s.total)])} />
      </div>
    </div>
  );
}

const List = ({ title, rows, tone }) => (
  <div className="card">
    <h2 className={`mb-1 ${tone === 'bad' ? 'text-red-700' : tone === 'warn' ? 'text-amber-800' : ''}`}>{title}</h2>
    {rows.length === 0 && <p className="py-3 text-sm text-slate-400">Nothing to show.</p>}
    {rows.map(([a, b], i) => <div key={i} className="flex justify-between gap-3 border-t border-slate-100 py-2 text-sm first:border-t-0"><span className="truncate">{a}</span><span className="shrink-0 text-slate-500">{b}</span></div>)}
  </div>
);
