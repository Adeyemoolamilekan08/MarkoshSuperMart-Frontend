import { useEffect, useState } from 'react';
import { PackagePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import { api, errorText, naira } from '../api';
import { refreshProducts } from '../sync';

const empty = { sku: '', name: '', category_id: '', unit: 'pcs', cost_price: '', selling_price: '', quantity: 0, min_stock: 5 };

export default function Products() {
  const [items, setItems] = useState([]);
  const [cats, setCats] = useState([]);
  const [q, setQ] = useState('');
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');

  const load = () => api.get('/products', { params: { search: q } }).then((r) => setItems(r.data));
  useEffect(() => { load(); api.get('/categories').then((r) => setCats(r.data)); }, [q]);

  const save = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const body = { ...form, category_id: form.category_id || null };
      form.id ? await api.put(`/products/${form.id}`, body) : await api.post('/products', body);
      setForm(null); load(); refreshProducts();
    } catch (err) { setError(errorText(err)); }
  };

  const receive = async (p) => {
    const quantity = Number(window.prompt(`Units received for ${p.name}:`));
    if (!quantity) return;
    const unit_cost = Number(window.prompt('Cost per unit (NGN):', p.cost_price));
    try { await api.post(`/products/${p.id}/adjust`, { type: 'received', quantity, unit_cost }); load(); refreshProducts(); }
    catch (err) { window.alert(errorText(err)); }
  };

  const archive = async (p) => {
    if (!window.confirm(`Archive ${p.name}? Its sales history is kept.`)) return;
    await api.delete(`/products/${p.id}`); load(); refreshProducts();
  };

  const field = (key, label, type = 'text') => (
    <label className="block text-sm">{label}
      <input className="input mt-1" type={type} value={form[key] ?? ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} required={key !== 'unit'} disabled={key === 'quantity' && !!form.id} />
    </label>
  );

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input className="input" placeholder="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn shrink-0" onClick={() => setForm(empty)}><Plus size={16} /> Add</button>
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{['SKU', 'Name', 'Category', 'Cost', 'Price', 'Stock', ''].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
          <tbody>
            {items.map((p) => (
              <tr key={p.id} className="border-t border-slate-100">
                <td className="px-3 py-2">{p.sku}</td><td className="px-3 py-2">{p.name}</td><td className="px-3 py-2">{p.category?.name}</td>
                <td className="px-3 py-2">{naira(p.cost_price)}</td><td className="px-3 py-2">{naira(p.selling_price)}</td>
                <td className={`px-3 py-2 ${p.quantity <= p.min_stock ? 'font-semibold text-red-600' : ''}`}>{p.quantity}</td>
                <td className="flex gap-1 px-3 py-2">
                  <button className="btn-ghost p-1.5" title="Receive stock" onClick={() => receive(p)}><PackagePlus size={14} /></button>
                  <button className="btn-ghost p-1.5" title="Edit" onClick={() => setForm(p)}><Pencil size={14} /></button>
                  <button className="btn-ghost p-1.5" title="Archive" onClick={() => archive(p)}><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan="7" className="px-3 py-6 text-center text-slate-400">No products yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {form && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={save} className="card max-h-full w-full max-w-md space-y-3 overflow-auto">
            <h2 className="font-semibold">{form.id ? 'Edit product' : 'New product'}</h2>
            {error && <p className="text-sm text-red-700">{error}</p>}
            {field('sku', 'SKU')}{field('name', 'Name')}
            <label className="block text-sm">Category
              <select className="input mt-1" value={form.category_id ?? ''} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
                <option value="">None</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            {field('unit', 'Unit')}{field('cost_price', 'Purchase price', 'number')}{field('selling_price', 'Selling price', 'number')}
            {field('quantity', 'Opening quantity', 'number')}{field('min_stock', 'Minimum stock', 'number')}
            <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setForm(null)}>Cancel</button><button className="btn">Save</button></div>
          </form>
        </div>
      )}
    </div>
  );
}
