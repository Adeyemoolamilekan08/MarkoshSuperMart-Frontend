import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Boxes, Coins, Package, Percent, Receipt, ShoppingBag, Undo2, Users } from 'lucide-react';
import { Area, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, can, errorText, naira } from '../api';
import { PageHead } from '../ui';

const ranges = { Today: 0, '7 days': 6, '30 days': 29 };
// 'stockcount.approved' -> 'Stock count approved'
const words = (code) => {
  const [subject, ...rest] = String(code).split('.');
  const text = `${{ stockcount: 'stock count' }[subject] ?? subject} ${rest.join(' ')}`.replace(/[._]/g, ' ').replace(/\s+/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
};
const day = (offset) => new Date(Date.now() - offset * 864e5).toISOString().slice(0, 10);

export default function Dashboard() {
  const [range, setRange] = useState('Today');
  const [d, setD] = useState(null);
  const [alerts, setAlerts] = useState(null);
  const [backup, setBackup] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [tries, setTries] = useState(0);

  useEffect(() => {
    setLoadError('');
    api.get('/dashboard', { params: { from: day(ranges[range]), to: day(0) } }).then((r) => setD(r.data)).catch((e) => { setD(null); setLoadError(errorText(e)); });
  }, [range, tries]);
  useEffect(() => { if (can('system.manage')) api.get('/backups').then((r) => setBackup(r.data.status)).catch(() => {}); }, []);
  useEffect(() => { api.get('/alerts').then((r) => setAlerts(r.data)).catch(() => setAlerts(null)); }, []);

  if (!d && loadError) {
    return (
      <div className="notice notice-bad max-w-xl space-y-2">
        <p className="font-medium">The dashboard could not be loaded.</p>
        <p>{loadError}</p>
        <button type="button" className="btn-ghost" onClick={() => setTries((n) => n + 1)}>Try again</button>
      </div>
    );
  }
  if (!d) return <p className="text-sm text-slate-500">Loading dashboard (requires an internet connection)...</p>;

  // The server may be an older version than this screen (a new app, an API not yet updated): missing parts show as empty or a dash and never crash the page.
  const profitChart = d.profit_chart ?? [];
  const activity = d.activity ?? [];
  const lowStock = d.low_stock ?? [];
  const topProducts = d.top_products ?? [];
  const recent = d.recent ?? [];
  const dash = (v) => (v === undefined || v === null ? '-' : v);

  const compact = (v) => new Intl.NumberFormat('en-NG', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
  // Profit leads; the rest are grouped by what they tell you so the page can be read top to bottom.
  const breakdown = [['Net sales (after refunds)', naira(d.revenue)], ['Cost of goods', naira(d.cost_of_goods)], ['Gross profit', naira(d.gross_profit)], ['Expenses', naira(d.expenses)], ['Stock losses', naira(d.stock_losses)]];
  // Each figure gets one soft colour so the row can be scanned: teal = selling, sky = people and stock, amber = money given back.
  const metrics = [
    ['Sales in period', d.sales_count, Receipt, 'teal'], ['Sales today', dash(d.sales_today), ShoppingBag, 'teal'], ['Customers', dash(d.customers), Users, 'sky'], ['Refunds', naira(d.refunds), Undo2, 'amber'],
    ['Discounts given', naira(d.discounts), Percent, 'amber'], ['Products on sale', d.products, Package, 'sky'], ['Units in stock', d.stock_units, Boxes, 'sky'], ['Stock value (at cost)', naira(d.stock_value), Coins, 'teal'],
  ];
  const chip = { teal: 'bg-teal-50 text-teal-700', sky: 'bg-sky-50 text-sky-700', amber: 'bg-amber-50 text-amber-700' };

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

      <section className="card grid gap-0 overflow-hidden p-0 lg:grid-cols-[minmax(0,20rem)_1fr]">
        <div className="bg-gradient-to-br from-teal-700 to-teal-900 p-5 text-white">
          <p className="text-sm text-teal-100">Net profit</p>
          <p className={`mt-1 text-3xl font-semibold tracking-tight ${Number(d.net_profit) < 0 ? 'text-amber-200' : 'text-white'}`}>{naira(d.net_profit)}</p>
          <dl className="mt-5 space-y-2 text-sm">
            {breakdown.map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-3 border-t border-white/10 pt-2 first:border-t-0 first:pt-0"><dt className="text-teal-100/90">{k}</dt><dd className="font-medium">{v}</dd></div>)}
          </dl>
        </div>
        <div className="min-w-0 p-5">
          <h2>Sales and profit by day</h2>
          <div className="relative mt-3 h-56">
            {!profitChart.some((c) => Number(c.net_sales) !== 0 || Number(c.net_profit) !== 0) && <p className="absolute inset-0 z-10 flex items-center justify-center text-sm text-slate-400">No sales in this period.</p>}
            <ResponsiveContainer>
              <ComposedChart data={profitChart.map((c) => ({ day: c.day, net_sales: Number(c.net_sales), gross_profit: Number(c.gross_profit), net_profit: Number(c.net_profit) }))} margin={{ top: 4, right: 4, left: -8, bottom: 0 }}>
                <defs><linearGradient id="rev" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0d9488" stopOpacity={0.28} /><stop offset="100%" stopColor="#0f766e" stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid vertical={false} stroke="#eef0f3" />
                <XAxis dataKey="day" fontSize={12} tickLine={false} axisLine={false} tick={{ fill: '#64748b' }} tickFormatter={(v) => String(v).slice(5)} minTickGap={24} />
                <YAxis fontSize={12} tickLine={false} axisLine={false} tick={{ fill: '#64748b' }} tickFormatter={compact} width={52} />
                <Tooltip formatter={(v) => naira(v)} contentStyle={{ borderRadius: 8, border: '1px solid #e5e7eb', boxShadow: 'none', fontSize: 13 }} cursor={{ stroke: '#cbd5e1' }} />
                <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
                <Area name="Net sales" dataKey="net_sales" stroke="#0d9488" strokeWidth={2.5} fill="url(#rev)" dot={false} activeDot={{ r: 4 }} />
                <Line name="Gross profit" dataKey="gross_profit" stroke="#d97706" strokeWidth={2} strokeDasharray="5 3" dot={false} />
                <Line name="Net profit" dataKey="net_profit" stroke="#0f172a" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {metrics.map(([label, value, Icon, tone]) => (
          <div key={label} className="card flex items-center gap-3 px-4 py-3.5">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${chip[tone]}`}><Icon size={18} strokeWidth={1.75} /></span>
            <div className="min-w-0"><p className="text-xs leading-tight text-slate-500">{label}</p><p className="mt-0.5 break-words text-base font-semibold leading-tight">{value}</p></div>
          </div>
        ))}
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
        <List title="Low stock" rows={lowStock.map((p) => [p.name, `${p.quantity} left (min ${p.min_stock})`])} />
        <List title="Top products" rows={topProducts.map((p) => [p.name, `${p.qty} sold`])} />
        <List title="Recent sales" rows={recent.map((s) => [`${s.receipt_no} (${s.user?.name})`, naira(s.total)])} />
      </div>
      {activity.length > 0 && (
        <List title="Recent staff activity" rows={activity.map((a) => [`${a.user?.name ?? 'System'}: ${words(a.action)}`, new Date(a.created_at).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })])} />
      )}
    </div>
  );
}

const List = ({ title, rows, tone }) => (
  <div className="card">
    <h2 className={`mb-1 flex items-center gap-2 ${tone === 'bad' ? 'text-red-700' : tone === 'warn' ? 'text-amber-800' : ''}`}>
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${tone === 'bad' ? 'bg-red-500' : tone === 'warn' ? 'bg-amber-500' : 'bg-teal-600'}`} />{title}
    </h2>
    {rows.length === 0 && <p className="py-3 text-sm text-slate-400">Nothing to show.</p>}
    {rows.map(([a, b], i) => <div key={i} className="flex justify-between gap-3 border-t border-slate-100 py-2 text-sm first:border-t-0"><span className="truncate">{a}</span><span className="shrink-0 text-slate-500">{b}</span></div>)}
  </div>
);
