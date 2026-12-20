import { useEffect, useState } from 'react';
import { api, can, errorText, naira } from '../api';
import { Table, confirmBox, promptBox } from '../ui';

const badge = { open: 'bg-amber-100 text-amber-800', submitted: 'bg-sky-100 text-sky-800', approved: 'bg-emerald-100 text-emerald-800', cancelled: 'bg-slate-100 text-slate-500' };
const when = (d) => (d ? new Date(d).toLocaleString('en-NG') : '');

/** Stock count: walk the shelves, enter what you see, the owner approves the differences. */
export default function StockCount() {
  const [list, setList] = useState([]);
  const [open, setOpen] = useState(null); // the count being worked on
  const [q, setQ] = useState('');
  const [onlyDiff, setOnlyDiff] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const loadList = () => api.get('/stock-counts').then((r) => setList(r.data.data));
  const load = (id) => api.get(`/stock-counts/${id}`).then((r) => setOpen(r.data)).catch((e) => setError(errorText(e)));
  useEffect(() => { loadList(); }, []);

  const run = async (fn) => { try { setError(''); await fn(); await loadList(); } catch (e) { setError(errorText(e)); } };
  const start = () => run(async () => { const r = await api.post('/stock-counts', { note }); setNote(''); setOpen(r.data); });
  const act = (action, body = {}) => run(async () => { const r = await api.post(`/stock-counts/${open.id}/${action}`, body); setOpen(r.data); });

  const save = async (item, value) => {
    if (value === '' || value == null) return;
    const body = { counted_qty: Number(value) };
    try {
      setError('');
      try { await api.put(`/stock-counts/${open.id}/items/${item.product_id}`, body); }
      catch (e) {
        if (e.response?.data?.errors?.expiry_date) {
          const d = await promptBox(`${item.product.name}: enter the expiry date (YYYY-MM-DD) of the extra units`);
          if (!d) return;
          await api.put(`/stock-counts/${open.id}/items/${item.product_id}`, { ...body, expiry_date: d });
        } else throw e;
      }
      await load(open.id);
    } catch (e) { setError(errorText(e)); }
  };

  if (!open) {
    return (
      <div className="space-y-3">
        <h1 className="text-xl font-semibold">Stock counts</h1>
        {can('stock.count') && (
          <div className="card flex flex-wrap items-center gap-2">
            <input className="input w-auto flex-1" placeholder="Note (for example: end of month count)" value={note} onChange={(e) => setNote(e.target.value)} />
            <button className="btn" onClick={start}>Start a new count</button>
          </div>
        )}
        {error && <p className="text-sm text-red-700">{error}</p>}
        <Table rows={list} empty="No stock counts yet." cols={[
          ['Count', (r) => `#${r.id}`], ['Branch', (r) => r.branch?.code], ['Started', (r) => when(r.created_at)], ['By', (r) => r.starter?.name], ['Lines', (r) => r.items_count],
          ['Status', (r) => <span className={`rounded px-2 py-0.5 text-xs ${badge[r.status]}`}>{r.status}</span>],
          ['', (r) => <button className="btn-ghost" onClick={() => load(r.id)}>Open</button>],
        ]} />
      </div>
    );
  }

  const items = (open.items_view || []).filter((i) => (!q || `${i.product?.name} ${i.product?.sku}`.toLowerCase().includes(q.toLowerCase())) && (!onlyDiff || (i.variance ?? 0) !== 0));
  const t = open.totals;
  const editable = open.status === 'open' && can('stock.count');

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Stock count #{open.id} <span className={`ml-2 rounded px-2 py-0.5 text-xs ${badge[open.status]}`}>{open.status}</span></h1>
        <button className="btn-ghost" onClick={() => { setOpen(null); loadList(); }}>Back to list</button>
      </div>
      {open.note && <p className="text-sm text-slate-500">{open.note}</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-sm">
        <div className="card"><p className="text-xs text-slate-500">Counted</p><p className="font-semibold">{t.counted} of {t.lines}</p></div>
        <div className="card"><p className="text-xs text-slate-500">Missing</p><p className="font-semibold text-red-700">{t.short_units} units · {naira(t.short_value)}</p></div>
        <div className="card"><p className="text-xs text-slate-500">Extra</p><p className="font-semibold text-emerald-700">{t.over_units} units · {naira(t.over_value)}</p></div>
        <div className="card"><p className="text-xs text-slate-500">Not counted</p><p className="font-semibold">{t.not_counted}</p></div>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <input className="input w-auto" placeholder="Search product" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} /> Only differences</label>
        {open.status === 'open' && can('stock.count') && <button className="btn" onClick={async () => await confirmBox(`${t.not_counted} products were not counted and will be left unchanged. Submit?`) && act('submit')}>Submit count</button>}
        {open.status === 'submitted' && can('stock.count_approve') && <>
          <button className="btn" onClick={async () => await confirmBox('Approving changes the stock quantities. Continue?') && act('approve', { approval_note: await promptBox('Note (optional)') || undefined })}>Approve and adjust stock</button>
          <button className="btn-ghost" onClick={() => act('reopen')}>Send back for recount</button>
        </>}
        {['open', 'submitted'].includes(open.status) && <button className="btn-ghost" onClick={async () => await confirmBox('Cancel this count?') && act('cancel')}>Cancel count</button>}
      </div>
      <Table rows={items} empty="No products match." cols={[
        ['Product', (i) => <span>{i.product?.name}<span className="block text-xs text-slate-400">{i.product?.sku}</span></span>],
        ['Books said', (i) => i.system_qty ?? '-'],
        ['Counted', (i) => editable
          ? <input className="input w-24" type="number" min="0" defaultValue={i.counted_qty ?? ''} key={`${i.id}-${i.counted_qty}`} onBlur={(e) => e.target.value !== String(i.counted_qty ?? '') && save(i, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
          : (i.counted_qty ?? 'not counted')],
        ['Difference', (i) => i.variance == null ? '' : <span className={i.variance < 0 ? 'text-red-700' : i.variance > 0 ? 'text-emerald-700' : ''}>{i.variance > 0 ? '+' : ''}{i.variance}</span>],
        ['Value', (i) => i.variance ? naira(i.variance * i.unit_cost) : ''],
      ]} />
    </div>
  );
}
