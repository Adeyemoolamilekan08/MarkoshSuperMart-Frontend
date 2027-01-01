import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api, errorText, naira } from '../api';
import { refreshProducts } from '../sync';
import { Field, Modal, Table, promptBox } from '../ui';

const blank = { supplier_id: '', invoice_no: '', expected_on: '', notes: '', items: [{ product_id: '', qty: 1, unit_cost: '' }] };
const pay = { partial: 'bg-amber-100 text-amber-800', unpaid: 'bg-red-100 text-red-800', paid: 'bg-emerald-100 text-emerald-800' };

export default function Purchases() {
  const [rows, setRows] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [owed, setOwed] = useState(null);
  const [filter, setFilter] = useState('');
  const [form, setForm] = useState(null);
  const [receiving, setReceiving] = useState(null); // { po, lines: {itemId: {expiry_date,batch_no}} }
  const [paying, setPaying] = useState(null);
  const [error, setError] = useState('');

  const load = () => {
    api.get('/purchases', { params: filter === 'owing' ? { payment: 'owing' } : filter ? { status: filter } : {} }).then((r) => setRows(r.data));
    api.get('/payables').then((r) => setOwed(r.data));
  };
  useEffect(() => { load(); }, [filter]);
  useEffect(() => { api.get('/suppliers').then((r) => setSuppliers(r.data)); api.get('/products', { params: { all: 1 } }).then((r) => setProducts(r.data)); }, []);

  const setLine = (i, k, v) => setForm({ ...form, items: form.items.map((l, n) => (n === i ? { ...l, [k]: v } : l)) });
  const total = form ? form.items.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.unit_cost) || 0), 0) : 0;
  const run = async (fn, done) => { setError(''); try { await fn(); done?.(); load(); refreshProducts(); } catch (err) { setError(errorText(err)); } };

  const save = (e) => { e.preventDefault(); run(() => api.post('/purchases', form), () => setForm(null)); };
  const startReceive = (po) => setReceiving({ po, lines: {} });
  const confirmReceive = (e) => {
    e.preventDefault();
    const items = receiving.po.items.map((i) => ({ item_id: i.id, ...(receiving.lines[i.id] || {}) }));
    run(() => api.post(`/purchases/${receiving.po.id}/receive`, { items }), () => setReceiving(null));
  };
  const setRecv = (id, k, v) => setReceiving({ ...receiving, lines: { ...receiving.lines, [id]: { ...receiving.lines[id], [k]: v } } });
  const submitPay = (e) => { e.preventDefault(); const { po, ...body } = paying; run(() => api.post(`/purchases/${po.id}/pay`, { ...body, amount: Number(body.amount), from_till: body.method === 'cash' && body.from_till }), () => setPaying(null)); };
  const cancel = async (po) => { const reason = await promptBox(`Cancel PO-${po.id}? Reason:`); if (reason) run(() => api.post(`/purchases/${po.id}/cancel`, { reason })); };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Purchases</h1>
        <div className="flex items-center gap-2">
          <select className="input w-auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All orders</option><option value="ordered">Waiting for goods</option><option value="received">Received</option><option value="cancelled">Cancelled</option><option value="owing">Unpaid balance</option>
          </select>
          <button className="btn" onClick={() => setForm(blank)}><Plus size={16} /> New purchase</button>
        </div>
      </div>
      {owed && <p className="text-sm text-slate-600">This branch owes suppliers <b>{naira(owed.total_owed)}</b>{owed.by_supplier.length > 0 && ' (' + owed.by_supplier.map((s) => `${s.supplier}: ${naira(s.owed)}`).join(', ') + ')'}.</p>}
      {error && !form && !receiving && !paying && <p className="text-sm text-red-700">{error}</p>}
      <Table rows={rows} cols={[
        ['PO', (p) => <>PO-{p.id}{p.invoice_no && <p className="text-xs text-slate-400">Inv {p.invoice_no}</p>}</>], ['Supplier', (p) => p.supplier?.name],
        ['Items', (p) => p.items.map((i) => `${i.qty}x ${i.product?.name}`).join(', ')],
        ['Total', (p) => naira(p.total)], ['Paid', (p) => naira(p.paid)],
        ['Payment', (p) => p.status === 'cancelled' ? '-' : <span className={`rounded px-2 py-0.5 text-xs ${pay[p.payment_status]}`}>{p.payment_status} {p.balance > 0 && `(${naira(p.balance)} left)`}</span>],
        ['Status', (p) => p.status === 'cancelled' ? <span title={p.cancel_reason}>cancelled</span> : p.status],
        ['', (p) => (
          <div className="flex gap-1">
            {p.status === 'ordered' && <button className="btn-ghost" onClick={() => startReceive(p)}>Receive</button>}
            {p.status !== 'cancelled' && p.balance > 0 && <button className="btn-ghost" onClick={() => setPaying({ po: p, amount: p.balance, method: 'cash', reference: '', from_till: false })}>Pay</button>}
            {p.status === 'ordered' && Number(p.paid) === 0 && <button className="btn-ghost" onClick={() => cancel(p)}>Cancel</button>}
          </div>
        )],
      ]} />

      {form && (
        <Modal title="New purchase order" onClose={() => { setForm(null); setError(''); }}>
          <form onSubmit={save} className="space-y-3">
            {error && <p className="text-sm text-red-700">{error}</p>}
            <select className="input" value={form.supplier_id} onChange={(e) => setForm({ ...form, supplier_id: e.target.value })} required>
              <option value="">Select supplier</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Supplier invoice no." value={form.invoice_no} onChange={(e) => setForm({ ...form, invoice_no: e.target.value })} />
              <Field label="Expected on" type="date" value={form.expected_on} onChange={(e) => setForm({ ...form, expected_on: e.target.value })} />
            </div>
            {form.items.map((l, i) => (
              <div key={i} className="flex gap-1">
                <select className="input" value={l.product_id} onChange={(e) => setLine(i, 'product_id', e.target.value)} required>
                  <option value="">Product</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <input className="input w-16" type="number" min="1" value={l.qty} onChange={(e) => setLine(i, 'qty', e.target.value)} required />
                <input className="input w-24" type="number" min="0" step="0.01" placeholder="Cost price" aria-label="Cost price" value={l.unit_cost} onChange={(e) => setLine(i, 'unit_cost', e.target.value)} required />
                {form.items.length > 1 && <button type="button" onClick={() => setForm({ ...form, items: form.items.filter((_, n) => n !== i) })}><Trash2 size={14} /></button>}
              </div>
            ))}
            <button type="button" className="btn-ghost" onClick={() => setForm({ ...form, items: [...form.items, { product_id: '', qty: 1, unit_cost: '' }] })}>Add line</button>
            <Field label="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            <p className="text-right font-semibold">{naira(total)}</p>
            <button className="btn w-full">Create purchase order</button>
          </form>
        </Modal>
      )}

      {receiving && (
        <Modal title={`Receive PO-${receiving.po.id}`} onClose={() => { setReceiving(null); setError(''); }}>
          <form onSubmit={confirmReceive} className="space-y-3">
            <p className="text-sm text-slate-500">Confirm the goods arrived. Stock goes into this branch and the average cost is updated.</p>
            {error && <p className="text-sm text-red-700">{error}</p>}
            {receiving.po.items.map((i) => (
              <div key={i.id} className="space-y-1 text-sm">
                <p>{i.qty} x {i.product?.name}</p>
                {i.product?.track_expiry && (
                  <div className="flex gap-1">
                    <input className="input" type="date" required value={receiving.lines[i.id]?.expiry_date || ''} onChange={(e) => setRecv(i.id, 'expiry_date', e.target.value)} />
                    <input className="input" placeholder="Batch no." value={receiving.lines[i.id]?.batch_no || ''} onChange={(e) => setRecv(i.id, 'batch_no', e.target.value)} />
                  </div>
                )}
              </div>
            ))}
            <button className="btn w-full">Confirm received</button>
          </form>
        </Modal>
      )}

      {paying && (
        <Modal title={`Pay supplier - PO-${paying.po.id}`} onClose={() => { setPaying(null); setError(''); }}>
          <form onSubmit={submitPay} className="space-y-3">
            {error && <p className="text-sm text-red-700">{error}</p>}
            <p className="text-sm text-slate-500">Balance {naira(paying.po.balance)}</p>
            <Field label="Amount (NGN)" type="number" min="0.01" step="0.01" max={paying.po.balance} value={paying.amount} onChange={(e) => setPaying({ ...paying, amount: e.target.value })} required />
            <label className="block text-sm">Method<select className="input mt-1" value={paying.method} onChange={(e) => setPaying({ ...paying, method: e.target.value })}><option value="cash">Cash</option><option value="transfer">Bank transfer</option><option value="card">Card</option><option value="cheque">Cheque</option></select></label>
            {paying.method === 'cash' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!paying.from_till} onChange={(e) => setPaying({ ...paying, from_till: e.target.checked })} /> Paid from my open till</label>}
            <Field label="Reference (optional)" value={paying.reference} onChange={(e) => setPaying({ ...paying, reference: e.target.value })} />
            <button className="btn w-full">Record payment</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
