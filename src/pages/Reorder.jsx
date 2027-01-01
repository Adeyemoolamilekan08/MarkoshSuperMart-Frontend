import { useEffect, useState } from 'react';
import { api, errorText, naira } from '../api';
import { Table } from '../ui';

/** Products that are low or running out, the quantity to buy, and the cheapest supplier we have bought from. */
export default function Reorder() {
  const [data, setData] = useState({ rows: [], cover_days: 14 });
  const [suppliers, setSuppliers] = useState([]);
  const [pick, setPick] = useState({}); // product_id -> { on, qty, supplier_id, unit_cost }
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/suppliers').then((r) => setSuppliers(r.data));
    api.get('/reorder-suggestions').then((r) => {
      setData(r.data);
      setPick(Object.fromEntries(r.data.rows.map((x) => [x.product_id, { on: !!x.suggested_supplier_id, qty: x.suggested_qty, supplier_id: x.suggested_supplier_id || '', unit_cost: x.suggested_unit_cost }])));
    }).catch((e) => setError(errorText(e)));
  }, []);

  const set = (id, k, v) => setPick({ ...pick, [id]: { ...pick[id], [k]: v } });
  const chosen = data.rows.filter((r) => pick[r.product_id]?.on && pick[r.product_id].supplier_id && Number(pick[r.product_id].qty) > 0);

  const create = async () => {
    setError(''); setMsg('');
    const bySupplier = {};
    chosen.forEach((r) => { const p = pick[r.product_id]; (bySupplier[p.supplier_id] ||= []).push({ product_id: r.product_id, qty: Number(p.qty), unit_cost: Number(p.unit_cost) || 0 }); });
    try {
      for (const [supplier_id, items] of Object.entries(bySupplier)) await api.post('/purchases', { supplier_id: Number(supplier_id), items, notes: 'From reorder suggestions' });
      setMsg(`${Object.keys(bySupplier).length} purchase order(s) created. Open Purchases to review and receive them.`);
    } catch (e) { setError(errorText(e)); }
  };

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold">Reorder suggestions</h1>
      <p className="text-sm text-slate-500">Products at or below their minimum, or selling out within a week. Quantities cover about {data.cover_days} days of selling. The supplier shown is the one with the lowest last price in this branch.</p>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {msg && <p className="text-sm text-emerald-700">{msg}</p>}
      <button className="btn" disabled={!chosen.length} onClick={create}>Create purchase orders ({chosen.length} products)</button>
      <Table rows={data.rows} empty="Nothing needs reordering right now." cols={[
        ['', (r) => <input type="checkbox" checked={!!pick[r.product_id]?.on} onChange={(e) => set(r.product_id, 'on', e.target.checked)} />],
        ['Product', (r) => <span>{r.name}<span className="block text-xs text-slate-400">{r.sku}</span></span>],
        ['In stock', (r) => <span className={r.quantity <= 0 ? 'text-red-700' : ''}>{r.quantity} <span className="text-xs text-slate-400">(min {r.min_stock})</span></span>],
        ['Sold in 30 days', (r) => r.sold_last_30_days], ['Days left', (r) => r.days_left ?? '-'],
        ['Buy', (r) => <input className="input w-20" type="number" min="1" value={pick[r.product_id]?.qty ?? ''} onChange={(e) => set(r.product_id, 'qty', e.target.value)} />],
        ['Supplier', (r) => (
          <select className="input w-40" value={pick[r.product_id]?.supplier_id ?? ''} onChange={(e) => { const s = r.suppliers.find((x) => String(x.supplier_id) === e.target.value); setPick({ ...pick, [r.product_id]: { ...pick[r.product_id], supplier_id: e.target.value, unit_cost: s ? s.last_cost : pick[r.product_id].unit_cost } }); }}>
            <option value="">Choose…</option>
            {r.suppliers.map((s) => <option key={s.supplier_id} value={s.supplier_id}>{s.supplier} · {naira(s.last_cost)}</option>)}
            {suppliers.filter((s) => s.is_active !== false && !r.suppliers.some((x) => x.supplier_id === s.id)).map((s) => <option key={s.id} value={s.id}>{s.name} (no price yet)</option>)}
          </select>)],
        ['Cost price', (r) => <input className="input w-24" type="number" min="0" step="0.01" value={pick[r.product_id]?.unit_cost ?? ''} onChange={(e) => set(r.product_id, 'unit_cost', e.target.value)} />],
      ]} />
    </div>
  );
}
