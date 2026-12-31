import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, Boxes, Coins, Minus, Package, Percent, Receipt, TrendingUp, Undo2, Users, Wallet } from 'lucide-react';
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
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
  const prev = d.previous ?? null;                 // older servers do not send it: the comparison is then simply left out
  const hourly = d.hourly ?? null;                 // only sent for a one-day view

  const compact = (v) => new Intl.NumberFormat('en-NG', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
  const versus = range === 'Today' ? 'yesterday' : `the ${range === '7 days' ? '7' : '30'} days before`;
  const num = (v) => Number(v) || 0;

  // One headline figure with a small "up or down on the last period" tag.
  const kpis = [
    { label: 'Net sales', value: naira(d.revenue), now: num(d.revenue), before: prev && num(prev.net_sales), Icon: Receipt, tone: 'teal', note: `${d.sales_count} sale${d.sales_count === 1 ? '' : 's'}` },
    { label: 'Net profit', value: naira(d.net_profit), now: num(d.net_profit), before: prev && num(prev.net_profit), Icon: TrendingUp, tone: num(d.net_profit) < 0 ? 'amber' : 'emerald', note: `Gross ${naira(d.gross_profit)}` },
    { label: 'Expenses', value: naira(d.expenses), now: num(d.expenses), before: prev && num(prev.expenses), Icon: Wallet, tone: 'amber', note: `Stock losses ${naira(d.stock_losses)}`, lowerIsBetter: true },
    { label: 'Stock value', value: naira(d.stock_value), Icon: Coins, tone: 'sky', note: `${d.stock_units} units, ${d.products} products` },
  ];
  const tone = { teal: 'bg-teal-50 text-teal-700', emerald: 'bg-emerald-50 text-emerald-700', sky: 'bg-sky-50 text-sky-700', amber: 'bg-amber-50 text-amber-700' };

  // Where each naira of net sales went. Profit is the part left over.
  const cogs = num(d.cost_of_goods), exp = num(d.expenses), loss = num(d.stock_losses), profit = num(d.net_profit);
  const parts = [['Cost of goods', cogs, '#0f766e'], ['Expenses', exp, '#f59e0b'], ['Stock losses', loss, '#ef4444'], ['Profit', Math.max(profit, 0), '#10b981']];
  const partsTotal = parts.reduce((a, [, v]) => a + v, 0);

  const bars = hourly
    ? hourly.filter((h) => h.hour >= 6 && h.hour <= 22 || h.sales > 0).map((h) => ({ label: `${String(h.hour).padStart(2, '0')}:00`, sales: num(h.sales) }))
    : profitChart.map((c) => ({ label: String(c.day).slice(5), sales: num(c.net_sales), profit: num(c.net_profit) }));
  const hasSales = bars.some((b) => b.sales !== 0);

  const small = [
    ['Customers', dash(d.customers), Users], ['Refunds', naira(d.refunds), Undo2], ['Discounts given', naira(d.discounts), Percent], ['Sales today', dash(d.sales_today), Receipt], ['Products on sale', d.products, Package], ['Units in stock', d.stock_units, Boxes],
  ];
  const maxQty = Math.max(1, ...topProducts.map((p) => num(p.qty)));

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

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Key figures">
        {kpis.map((k) => <Kpi key={k.label} k={k} tone={tone[k.tone]} versus={versus} />)}
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="card min-w-0 p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2>{hourly ? 'Sales by hour' : 'Sales and profit by day'}</h2>
            <p className="text-xs text-slate-500">{hourly ? 'Net sales per hour, today' : 'Bars: net sales. Line: net profit'}</p>
          </div>
          <div className="relative mt-4 h-64">
            {!hasSales && <p className="absolute inset-0 z-10 flex items-center justify-center text-sm text-slate-400">No sales in this period.</p>}
            <ResponsiveContainer>
              <ComposedChart data={bars} margin={{ top: 4, right: 4, left: -8, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#eef0f3" />
                <XAxis dataKey="label" fontSize={12} tickLine={false} axisLine={false} tick={{ fill: '#64748b' }} minTickGap={hourly ? 12 : 24} />
                <YAxis fontSize={12} tickLine={false} axisLine={false} tick={{ fill: '#64748b' }} tickFormatter={compact} width={52} />
                <Tooltip formatter={(v, n) => [naira(v), n]} contentStyle={{ borderRadius: 10, border: '1px solid #e5e7eb', boxShadow: '0 4px 16px rgba(15,23,42,.08)', fontSize: 13 }} cursor={{ fill: 'rgba(13,148,136,.06)' }} />
                <Bar name="Net sales" dataKey="sales" fill="#14b8a6" radius={[6, 6, 0, 0]} maxBarSize={36} />
                {!hourly && <Line name="Net profit" dataKey="profit" stroke="#0f172a" strokeWidth={2.25} dot={bars.length < 12 ? { r: 3 } : false} />}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <h2>Where the money went</h2>
          {num(d.revenue) <= 0 && partsTotal === 0 ? <p className="py-8 text-center text-sm text-slate-400">Nothing to split yet.</p> : (
            <>
              <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-slate-100" role="img" aria-label="Share of net sales by cost, expenses, losses and profit">
                {parts.map(([k, v, c]) => v > 0 && <span key={k} style={{ width: `${(v / partsTotal) * 100}%`, background: c }} title={`${k}: ${naira(v)}`} />)}
              </div>
              <dl className="mt-4 space-y-2.5 text-sm">
                {parts.map(([k, v, c]) => (
                  <div key={k} className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-2 text-slate-600"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: c }} />{k}</dt>
                    <dd className="font-medium">{k === 'Profit' ? naira(profit) : naira(v)}</dd>
                  </div>
                ))}
              </dl>
              {profit < 0 && <p className="notice notice-warn mt-4">This period is running at a loss.</p>}
              <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">Net sales {naira(d.revenue)}, after refunds.</p>
            </>
          )}
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" aria-label="More figures">
        {small.map(([label, value, Icon]) => (
          <div key={label} className="flex items-center gap-3 rounded-xl border border-line bg-white/70 px-3.5 py-3">
            <Icon size={17} strokeWidth={1.75} className="shrink-0 text-slate-400" />
            <div className="min-w-0"><p className="text-xs text-slate-500">{label}</p><p className="break-words text-sm font-semibold leading-snug">{value}</p></div>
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
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Low stock" to="/products" link="View products" empty={lowStock.length === 0}>
          {lowStock.map((p) => {
            const out = num(p.quantity) <= 0;
            return (
              <li key={p.id} className="py-2.5">
                <div className="flex justify-between gap-3 text-sm"><span className="min-w-0 break-words">{p.name}</span><span className={`shrink-0 font-medium ${out ? 'text-red-600' : 'text-amber-700'}`}>{out ? 'Out of stock' : `${p.quantity} left`}</span></div>
                <div className="mt-1.5 h-1.5 rounded-full bg-slate-100"><div className={`h-full rounded-full ${out ? 'bg-red-500' : 'bg-amber-400'}`} style={{ width: `${Math.min(100, (num(p.quantity) / Math.max(1, num(p.min_stock))) * 100)}%` }} /></div>
              </li>
            );
          })}
        </Panel>
        <Panel title="Top products" to="/sales" link="View sales" empty={topProducts.length === 0}>
          {topProducts.map((p, i) => (
            <li key={`${p.name}-${i}`} className="flex items-center gap-3 py-2.5 text-sm">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-xs font-semibold text-teal-700">{i + 1}</span>
              <div className="min-w-0 flex-1"><p className="break-words">{p.name}</p><div className="mt-1 h-1.5 rounded-full bg-slate-100"><div className="h-full rounded-full bg-teal-500" style={{ width: `${(num(p.qty) / maxQty) * 100}%` }} /></div></div>
              <span className="shrink-0 text-slate-500">{p.qty} sold</span>
            </li>
          ))}
        </Panel>
        <Panel title="Recent sales" to="/sales" link="View all" empty={recent.length === 0}>
          {recent.map((s) => (
            <li key={s.id ?? s.receipt_no} className="flex items-center gap-3 py-2.5 text-sm">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">{(s.user?.name ?? '?').slice(0, 1).toUpperCase()}</span>
              <div className="min-w-0 flex-1"><p className="truncate font-medium">{naira(s.total)}</p><p className="truncate text-xs text-slate-500">{s.receipt_no} · {s.user?.name}</p></div>
            </li>
          ))}
        </Panel>
      </div>
      {activity.length > 0 && (
        <Panel title="Recent staff activity" empty={false}>
          {activity.map((a, i) => (
            <li key={a.id ?? i} className="flex justify-between gap-3 py-2 text-sm"><span className="min-w-0 break-words">{a.user?.name ?? 'System'}: {words(a.action)}</span><span className="shrink-0 text-slate-500">{new Date(a.created_at).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></li>
          ))}
        </Panel>
      )}
    </div>
  );
}

function Kpi({ k, tone, versus }) {
  const { Icon } = k;
  let delta = null;
  if (k.before !== undefined && k.before !== null && k.before !== false) {
    if (k.before === 0 && k.now === 0) delta = { text: `Same as ${versus}`, kind: 'flat' };
    else if (k.before === 0) delta = { text: `New vs ${versus}`, kind: 'up' };
    else {
      const pct = ((k.now - k.before) / Math.abs(k.before)) * 100;
      const kind = Math.abs(pct) < 0.5 ? 'flat' : pct > 0 ? 'up' : 'down';
      delta = { text: `${Math.abs(pct).toFixed(0)}% vs ${versus}`, kind };
    }
  }
  const good = k.lowerIsBetter ? 'down' : 'up', bad = k.lowerIsBetter ? 'up' : 'down';
  const colour = !delta || delta.kind === 'flat' ? 'bg-slate-100 text-slate-600' : delta.kind === good ? 'bg-emerald-50 text-emerald-700' : delta.kind === bad ? 'bg-red-50 text-red-700' : '';
  const Arrow = delta?.kind === 'up' ? ArrowUpRight : delta?.kind === 'down' ? ArrowDownRight : Minus;
  return (
    <div className="card p-3.5 sm:p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">{k.label}</p>
        <span className={`hidden h-9 w-9 items-center justify-center rounded-xl sm:flex ${tone}`}><Icon size={18} strokeWidth={1.75} /></span>
      </div>
      <p className="mt-2 break-words text-lg font-semibold tracking-tight sm:text-2xl">{k.value}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
        {delta && <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-medium ${colour}`}><Arrow size={13} />{delta.text}</span>}
        <span className="text-slate-500">{k.note}</span>
      </div>
    </div>
  );
}

function Panel({ title, to, link, empty, children }) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2>{title}</h2>
        {to && <Link to={to} className="text-xs font-medium text-teal-700 hover:underline">{link}</Link>}
      </div>
      {empty ? <p className="py-6 text-center text-sm text-slate-400">Nothing to show.</p> : <ul className="mt-1 divide-y divide-slate-100">{children}</ul>}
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
