import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api, errorText, naira } from '../api';
import { refreshProducts } from '../sync';
import { Modal, Table } from '../ui';

const blank = { supplier_id: '', items: [{ product_id: '', qty: 1, unit_cost: '' }] };

export default function Purchases() {
  const [rows, setRows] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');

  const load = () => api.get('/purchases').then((r) => setRows(r.data));
  useEffect(() => { load(); api.get('/suppliers').then((r) => setSuppliers(r.data)); api.get('/products').then((r) => setProducts(r.data)); }, []);

  const setLine = (i, k, v) => setForm({ ...form, items: form.items.map((l, n) => (n === i ? { ...l, [k]: v } : l)) });
  const total = form ? form.items.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.unit_cost) || 0), 0) : 0;

  const save = async (e) => {
    e.preventDefault();
    try { await api.post('/purchases', form); setForm(null); setError(''); load(); } catch (err) { setError(errorText(err)); }
  };
  const act = async (fn) => { try { await fn(); load(); refreshProducts(); } catch (err) { window.alert(errorText(err)); } };

  return (
    <div className="space-y-3">
      <div className="flex justify-between"><h1 className="text-xl font-semibold">Purchases</h1><button className="btn" onClick={() => setForm(blank)}><Plus size={16} /> New purchase</button></div>
      <Table rows={rows} cols={[
        ['PO', (p) => `PO-${p.id}`], ['Supplier', (p) => p.supplier?.name], ['Items', (p) => p.items.map((i) => `${i.qty}x ${i.product?.name}`).join(', ')],
        ['Total', (p) => naira(p.total)], ['Balance', (p) => naira(p.total - p.paid)], ['Status', (p) => p.status],
        ['', (p) => (
          <div className="flex gap-1">
            {p.status === 'ordered' && <button className="btn-ghost" onClick={() => window.confirm('Confirm goods received? Stock will increase.') && act(() => api.post(`/purchases/${p.id}/receive`))}>Receive</button>}
            {p.total - p.paid > 0 && <button className="btn-ghost" onClick={() => { const a = Number(window.prompt('Payment amount (NGN):')); if (a) act(() => api.post(`/purchases/${p.id}/pay`, { amount: a })); }}>Pay</button>}
          </div>
        )],
      ]} />
      {form && (
        <Modal title="New purchase order" onClose={() => setForm(null)}>
          <form onSubmit={save} className="space-y-3">
            {error && <p className="text-sm text-red-700">{error}</p>}
            <select className="input" value={form.supplier_id} onChange={(e) => setForm({ ...form, supplier_id: e.target.value })} required>
              <option value="">Select supplier</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            {form.items.map((l, i) => (
              <div key={i} className="flex gap-1">
                <select className="input" value={l.product_id} onChange={(e) => setLine(i, 'product_id', e.target.value)} required>
                  <option value="">Product</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <input className="input w-16" type="number" min="1" value={l.qty} onChange={(e) => setLine(i, 'qty', e.target.value)} required />
                <input className="input w-24" type="number" min="0" placeholder="Cost" value={l.unit_cost} onChange={(e) => setLine(i, 'unit_cost', e.target.value)} required />
                {form.items.length > 1 && <button type="button" onClick={() => setForm({ ...form, items: form.items.filter((_, n) => n !== i) })}><Trash2 size={14} /></button>}
              </div>
            ))}
            <button type="button" className="btn-ghost" onClick={() => setForm({ ...form, items: [...form.items, { product_id: '', qty: 1, unit_cost: '' }] })}>Add line</button>
            <p className="text-right font-semibold">{naira(total)}</p>
            <button className="btn w-full">Create purchase order</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
