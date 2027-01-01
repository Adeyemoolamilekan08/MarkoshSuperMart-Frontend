import { useEffect, useState } from 'react';
import { ClipboardList, History, PackagePlus, Pencil, Plus, SlidersHorizontal, Trash2, Upload } from 'lucide-react';
import { api, can, errorText, getBranch, getUser, naira } from '../api';
import { refreshProducts } from '../sync';
import { Field, Modal, Pager, Table, alertBox, confirmBox, usePage } from '../ui';
import ImportProducts from './ImportProducts.jsx';

const empty = { sku: '', name: '', category_id: '', unit: 'pcs', cost_price: '', selling_price: '', quantity: 0, min_stock: 5, track_expiry: false, expiry_date: '', batch_no: '', scope: '' };
const today = () => new Date().toISOString().slice(0, 10);

// Products are shared across branches (one catalogue) or belong to one branch. Price, cost, stock and
// availability on this screen always belong to the branch you are working in.
export default function Products() {
  const me = getUser();
  const branch = getBranch();
  const [items, setItems] = useState([]);
  const [cats, setCats] = useState([]);
  const [q, setQ] = useState('');
  const [form, setForm] = useState(null);
  const [priceHist, setPriceHist] = useState(null);
  const [stockForm, setStockForm] = useState(null);
  const [history, setHistory] = useState(null);
  const [error, setError] = useState('');
  const [showImport, setShowImport] = useState(false);

  const [page, setPage] = usePage(q);
  const [pageInfo, setPageInfo] = useState({ last: 1, total: 0 });
  // Paged, so a catalogue of thousands of products stays fast.
  const load = () => api.get('/products', { params: { search: q, all: 1, page, per_page: 50 } }).then((r) => { setItems(r.data.data); setPageInfo({ last: r.data.last_page, total: r.data.total }); });
  useEffect(() => { const t = setTimeout(load, q ? 250 : 0); return () => clearTimeout(t); }, [q, page]);
  useEffect(() => { api.get('/categories').then((r) => setCats(r.data)); }, []);
  const changed = () => { load(); refreshProducts(); };

  const isShared = (p) => p.scope === 'shared';
  const canEditCatalogue = (p) => !p.id || !isShared(p) || me.all_branches; // shared catalogue data is owner-only

  const save = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const body = { ...form, category_id: form.category_id || null, expiry_date: form.expiry_date || null, batch_no: form.batch_no || null, scope: form.scope || undefined };
      if (form.id) {
        const { quantity, expiry_date, batch_no, scope, cost_price, ...rest } = body; // stock changes go through Receive / Adjust, never an edit
        const { data: saved } = await api.put(`/products/${form.id}`, canEditCatalogue(form) ? rest : { selling_price: rest.selling_price, min_stock: rest.min_stock, is_available: rest.is_available });
        if (saved.price_pending) alertBox(`The other changes are saved. The new selling price ${naira(saved.price_pending.new_price)} must be approved by the owner before it applies.`);
      } else {
        await api.post('/products', body);
        setQ(body.sku); // the list is paged and sorted by name, so search for the new product to show it
      }
      setForm(null); changed();
    } catch (err) { setError(errorText(err)); }
  };

  const saveStock = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const f = stockForm;
      await api.post(`/products/${f.product.id}/adjust`, {
        type: f.type, quantity: Number(f.quantity), unit_cost: f.type === 'received' && f.unit_cost !== '' ? Number(f.unit_cost) : undefined,
        reason: f.reason || undefined, expiry_date: f.expiry_date || undefined, batch_no: f.batch_no || undefined,
      });
      setStockForm(null); changed();
    } catch (err) { setError(errorText(err)); }
  };

  const archive = async (p) => {
    if (!await confirmBox(`Archive ${p.name}${isShared(p) ? ' for ALL branches' : ''}? Its sales history is kept.`)) return;
    try { await api.delete(`/products/${p.id}`); changed(); } catch (err) { alertBox(errorText(err)); }
  };

  const sellHere = async (p) => {
    if (!await confirmBox(`Sell ${p.name} in ${branch?.name} at ${naira(p.selling_price)}?`)) return;
    try { await api.put(`/products/${p.id}`, { is_available: true }); changed(); } catch (err) { alertBox(errorText(err)); }
  };

  const openHistory = async (p) => {
    const [m, b] = await Promise.all([api.get('/stock/movements', { params: { product_id: p.id } }), api.get('/stock/batches', { params: { product_id: p.id } })]);
    setHistory({ product: p, movements: m.data.data, batches: b.data });
  };
  const writeOff = async (b) => {
    if (!await confirmBox(`Write off ${b.qty_remaining} expired unit(s)?`)) return;
    try { await api.post(`/stock/batches/${b.batch_id ?? b.id}/write-off`); openHistory(history.product); changed(); } catch (err) { alertBox(errorText(err)); }
  };

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const editing = !!form?.id;
  const lockCatalogue = form && !canEditCatalogue(form);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-slate-500">Showing stock, cost price, selling price and availability for <b>{branch?.name}</b></p>
      </div>
      <div className="flex gap-2">
        <input className="input" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn-ghost shrink-0" onClick={() => setShowImport(true)}><Upload size={16} /> Import CSV</button>
        <button className="btn shrink-0" onClick={() => { setError(''); setForm({ ...empty, scope: me.all_branches ? 'shared' : 'branch' }); }}><Plus size={16} /> Add</button>
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-medium text-slate-500"><tr>{['SKU', 'Name', 'Category', 'Type', 'Cost price', 'Selling price', 'Stock', 'Status', ''].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
          <tbody>
            {items.map((p) => (
              <tr key={p.id} className={`border-t border-slate-100 ${p.is_available ? '' : 'bg-slate-50 text-slate-400'}`}>
                <td className="px-3 py-2">{p.sku}</td>
                <td className="px-3 py-2">{p.name}{p.track_expiry && <span className="ml-1 rounded bg-amber-100 px-1 text-[10px] text-amber-800">expiry</span>}</td>
                <td className="px-3 py-2">{p.category?.name}</td>
                <td className="px-3 py-2 text-xs">{isShared(p) ? 'Shared' : 'This branch only'}</td>
                <td className="px-3 py-2">{naira(p.cost_price)}</td><td className="px-3 py-2">{naira(p.selling_price)}</td>
                <td className={`px-3 py-2 ${p.quantity <= p.min_stock ? 'font-semibold text-red-600' : ''}`}>{p.quantity}</td>
                <td className="px-3 py-2 text-xs">{p.is_available ? 'On sale' : <>Not sold here <button className="btn-ghost px-2 py-1 text-xs" onClick={() => sellHere(p)}>Sell here</button></>}</td>
                <td className="flex gap-1 px-3 py-2">
                  {can('stock.adjust') && <button className="btn-ghost p-1.5" title="Receive stock" onClick={() => { setError(''); setStockForm({ product: p, type: 'received', quantity: '', unit_cost: p.cost_price, reason: '', expiry_date: '', batch_no: '' }); }}><PackagePlus size={14} /></button>}
                  {can('stock.adjust') && <button className="btn-ghost p-1.5" title="Adjust stock (damaged, expired, count)" onClick={() => { setError(''); setStockForm({ product: p, type: 'damaged', quantity: '', unit_cost: '', reason: '', expiry_date: '', batch_no: '' }); }}><SlidersHorizontal size={14} /></button>}
                  <button className="btn-ghost p-1.5" title="Stock history" onClick={() => openHistory(p)}><History size={14} /></button>
                  <button className="btn-ghost p-1.5" title="Selling price history" onClick={() => api.get(`/products/${p.id}/price-history`).then((r) => setPriceHist({ product: p, ...r.data })).catch((e) => setError(errorText(e)))}><History size={14} /></button>
                  <button className="btn-ghost p-1.5" title="Edit" onClick={() => { setError(''); setForm({ ...p, category_id: p.category_id ?? '' }); }}><Pencil size={14} /></button>
                  <button className="btn-ghost p-1.5" title="Archive" onClick={() => archive(p)}><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan="9" className="px-3 py-6 text-center text-slate-400">No products yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <Pager page={page} last={pageInfo.last} total={pageInfo.total} onPage={setPage} />

      {priceHist && (
        <Modal title={`Selling price history: ${priceHist.product.name}`} onClose={() => setPriceHist(null)}>
          <p className="text-sm">Current selling price: <b>{naira(priceHist.current_price)}</b></p>
          <Table rows={priceHist.history} empty="The selling price has never been changed." cols={[['When', (h) => new Date(h.changed_at).toLocaleString('en-NG')], ['From', (h) => naira(h.from)], ['To', (h) => naira(h.to)], ['By', (h) => h.changed_by || '-']]} />
        </Modal>
      )}
      {form && (
        <Modal title={editing ? `Edit ${form.name}` : 'New product'} onClose={() => setForm(null)}>
          <form onSubmit={save} className="space-y-3">
            {lockCatalogue && <p className="rounded bg-amber-50 p-2 text-xs text-amber-800">This product is shared by all branches. Only the owner can change its name, SKU, category or unit. You can change this branch's selling price, minimum stock and availability.</p>}
            <Field label="SKU" value={form.sku} onChange={set('sku')} required disabled={lockCatalogue} />
            <Field label="Name" value={form.name} onChange={set('name')} required disabled={lockCatalogue} />
            <label className="block text-sm">Category
              <select className="input mt-1" value={form.category_id ?? ''} onChange={set('category_id')} disabled={lockCatalogue}>
                <option value="">None</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <Field label="Unit" value={form.unit ?? ''} onChange={set('unit')} disabled={lockCatalogue} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!form.track_expiry} onChange={set('track_expiry')} disabled={lockCatalogue} /> Track expiry dates (food, drinks, medicine)</label>
            {!editing && me.all_branches && (
              <label className="block text-sm">Who sells this product?
                <select className="input mt-1" value={form.scope} onChange={set('scope')}>
                  <option value="shared">All branches (shared catalogue)</option><option value="branch">{branch?.name} only</option>
                </select>
              </label>
            )}
            <p className="text-sm font-semibold text-slate-700">{branch?.name} branch</p>
            {!editing && <Field label="Cost price" type="number" step="0.01" value={form.cost_price} onChange={set('cost_price')} required />}
            <Field label="Selling price" type="number" step="0.01" value={form.selling_price} onChange={set('selling_price')} required />
            <Field label="Minimum stock (low-stock alert)" type="number" value={form.min_stock} onChange={set('min_stock')} required />
            {editing && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!form.is_available} onChange={set('is_available')} /> Sold in this branch</label>}
            {!editing && <Field label="Opening quantity" type="number" min="0" value={form.quantity} onChange={set('quantity')} />}
            {!editing && form.track_expiry && Number(form.quantity) > 0 && (
              <>
                <Field label="Expiry date of opening stock" type="date" min={today()} value={form.expiry_date} onChange={set('expiry_date')} required />
                <Field label="Batch number (optional)" value={form.batch_no} onChange={set('batch_no')} />
              </>
            )}
            {error && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}
            <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setForm(null)}>Cancel</button><button className="btn">Save</button></div>
          </form>
        </Modal>
      )}

      {stockForm && (
        <Modal title={`${stockForm.type === 'received' ? 'Receive stock' : 'Adjust stock'}: ${stockForm.product.name}`} onClose={() => setStockForm(null)}>
          <form onSubmit={saveStock} className="space-y-3">
            {error && <p className="text-sm text-red-700">{error}</p>}
            <p className="text-xs text-slate-500">{branch?.name} branch. Now in stock: {stockForm.product.quantity}</p>
            <label className="block text-sm">What happened?
              <select className="input mt-1" value={stockForm.type} onChange={(e) => setStockForm({ ...stockForm, type: e.target.value })}>
                <option value="received">Stock received</option><option value="damaged">Damaged (remove)</option><option value="expired">Expired (remove)</option>
                <option value="returned">Returned to stock</option><option value="adjustment">Stock count correction (+ or -)</option>
              </select>
            </label>
            <Field label={stockForm.type === 'adjustment' ? 'Change (use - to remove)' : 'Units'} type="number" value={stockForm.quantity} onChange={(e) => setStockForm({ ...stockForm, quantity: e.target.value })} required />
            {stockForm.type === 'received' && <Field label="Cost price per unit" type="number" step="0.01" value={stockForm.unit_cost} onChange={(e) => setStockForm({ ...stockForm, unit_cost: e.target.value })} />}
            {stockForm.type === 'received' && stockForm.product.track_expiry && (
              <>
                <Field label="Expiry date" type="date" value={stockForm.expiry_date} onChange={(e) => setStockForm({ ...stockForm, expiry_date: e.target.value })} required />
                <Field label="Batch number (optional)" value={stockForm.batch_no} onChange={(e) => setStockForm({ ...stockForm, batch_no: e.target.value })} />
              </>
            )}
            <Field label="Reason (optional)" value={stockForm.reason} onChange={(e) => setStockForm({ ...stockForm, reason: e.target.value })} />
            <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setStockForm(null)}>Cancel</button><button className="btn">Save</button></div>
          </form>
        </Modal>
      )}

      {history && (
        <Modal title={`Stock history: ${history.product.name}`} onClose={() => setHistory(null)}>
          {history.batches.length > 0 && (
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-700">Batches in stock</p>
              {history.batches.map((b) => {
                const expired = b.expiry_date < today();
                return (
                  <div key={b.id} className={`flex items-center justify-between rounded border p-2 text-sm ${expired ? 'border-red-200 bg-red-50' : 'border-slate-200'}`}>
                    <span>{b.batch_no || `Batch ${b.id}`}: {b.qty_remaining} left, expires {b.expiry_date}{expired && ' (EXPIRED)'}</span>
                    {expired && can('stock.adjust') && <button className="btn-ghost px-2 py-1 text-xs" onClick={() => writeOff(b)}>Write off</button>}
                  </div>
                );
              })}
            </div>
          )}
          <Table rows={history.movements} cols={[
            ['When', (m) => new Date(m.created_at).toLocaleString('en-NG')], ['Type', (m) => m.type.replace('_', ' ')],
            ['Qty', (m) => (m.quantity > 0 ? `+${m.quantity}` : m.quantity)], ['Now', (m) => m.new_qty], ['By', (m) => m.user?.name ?? '-'],
          ]} />
        </Modal>
      )}
      {showImport && <ImportProducts onClose={() => setShowImport(false)} onDone={changed} />}
    </div>
  );
}
