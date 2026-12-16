import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Minus, Plus, Printer, Search, Trash2, X } from 'lucide-react';
import { can, getBranch, getUser, naira } from '../api';
import { db } from '../db';
import { recordSale } from '../sync';
import { brand } from '../brand';

const uuid = () => crypto.randomUUID?.() ?? 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); });

export default function Pos() {
  const user = getUser();
  const [q, setQ] = useState('');
  const [cart, setCart] = useState([]);
  const [method, setMethod] = useState('cash');
  const [tendered, setTendered] = useState('');
  const [discount, setDiscount] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');

  const products = useLiveQuery(() => db.products.toArray(), [], []);
  const shown = products.filter((p) => `${p.name} ${p.sku}`.toLowerCase().includes(q.toLowerCase())).slice(0, 60);

  const canDiscount = can('discount.apply');
  const branch = getBranch();
  const subtotal = cart.reduce((s, i) => s + i.selling_price * i.qty, 0);
  const disc = canDiscount ? Math.min(Number(discount) || 0, subtotal) : 0;
  const total = subtotal - disc;
  const paid = method === 'cash' ? Number(tendered) || 0 : total;

  const add = (p) => {
    setError('');
    setCart((c) => {
      const line = c.find((i) => i.id === p.id);
      if (line) return c.map((i) => (i.id === p.id ? { ...i, qty: Math.min(i.qty + 1, p.quantity) } : i));
      return p.quantity > 0 ? [...c, { ...p, qty: 1 }] : c;
    });
  };
  const change = (id, d) => setCart((c) => c.map((i) => (i.id === id ? { ...i, qty: Math.max(1, Math.min(i.qty + d, i.quantity)) } : i)));

  const checkout = async () => {
    if (!cart.length) return;
    if (paid < total) return setError('Amount tendered is less than the total.');
    const sale = {
      uuid: uuid(),
      items: cart.map((i) => ({ product_id: i.id, qty: i.qty })),
      payment_method: method, tendered: paid, discount: disc,
      sold_at: new Date().toISOString(), offline: !navigator.onLine,
    };
    await recordSale(sale);
    const saved = await db.sales.get(sale.uuid);
    setReceipt({ ...saved, lines: cart, subtotal, total, change: paid - total, cashier: user.name });
    setCart([]); setTendered(''); setDiscount('');
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
      <section>
        <div className="relative mb-3">
          <Search size={16} className="absolute left-3 top-3 text-slate-400" />
          <input className="input pl-9" placeholder="Search product name or SKU" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {shown.map((p) => (
            <button key={p.id} onClick={() => add(p)} disabled={p.quantity <= 0} className="card text-left hover:border-teal-600 disabled:opacity-40">
              <p className="line-clamp-2 text-sm font-medium">{p.name}</p>
              <p className="mt-1 text-sm text-teal-700">{naira(p.selling_price)}</p>
              <p className="text-xs text-slate-400">{p.quantity} in stock</p>
            </button>
          ))}
          {shown.length === 0 && <p className="col-span-full text-sm text-slate-400">No products match. Sync once while online to load products.</p>}
        </div>
      </section>

      <section className="card h-fit space-y-3">
        <h2 className="font-semibold">Cart</h2>
        {cart.length === 0 && <p className="text-sm text-slate-400">Select products to start a sale.</p>}
        {cart.map((i) => (
          <div key={i.id} className="flex items-center gap-2 text-sm">
            <span className="flex-1 truncate">{i.name}</span>
            <button className="btn-ghost p-1" onClick={() => change(i.id, -1)}><Minus size={14} /></button>
            <span className="w-6 text-center">{i.qty}</span>
            <button className="btn-ghost p-1" onClick={() => change(i.id, 1)}><Plus size={14} /></button>
            <span className="w-24 text-right">{naira(i.selling_price * i.qty)}</span>
            <button onClick={() => setCart(cart.filter((c) => c.id !== i.id))}><Trash2 size={14} className="text-red-600" /></button>
          </div>
        ))}
        <div className="space-y-2 border-t border-slate-200 pt-3 text-sm">
          <Row label="Subtotal" value={naira(subtotal)} />
          {canDiscount && <div className="flex items-center justify-between"><span>Discount</span><input className="input w-32" type="number" min="0" value={discount} onChange={(e) => setDiscount(e.target.value)} /></div>}
          <Row label="Total" value={naira(total)} bold />
          <select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="cash">Cash</option><option value="transfer">Bank transfer</option><option value="card">Card</option>
          </select>
          {method === 'cash' && <input className="input" type="number" min="0" placeholder="Amount tendered" value={tendered} onChange={(e) => setTendered(e.target.value)} />}
          {method === 'cash' && paid >= total && total > 0 && <Row label="Change" value={naira(paid - total)} />}
        </div>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button className="btn w-full" onClick={checkout} disabled={!cart.length}>Complete sale</button>
      </section>

      {receipt && <ReceiptModal r={receipt} onClose={() => setReceipt(null)} />}
    </div>
  );
}

const Row = ({ label, value, bold }) => <div className={`flex justify-between ${bold ? 'text-base font-semibold' : ''}`}><span>{label}</span><span>{value}</span></div>;

function ReceiptModal({ r, onClose }) {
  const [width, setWidth] = useState('80mm');
  const S = JSON.parse(localStorage.getItem('settings') || '{}');
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-full overflow-auto rounded-lg bg-white p-4">
        <div className="mb-3 flex items-center gap-2">
          <select className="input w-auto" value={width} onChange={(e) => setWidth(e.target.value)}><option value="80mm">80mm</option><option value="58mm">58mm</option></select>
          <button className="btn" onClick={() => window.print()}><Printer size={16} /> Print</button>
          <button className="btn-ghost" onClick={onClose}><X size={16} /></button>
        </div>
        <div id="receipt" style={{ width }} className="mx-auto font-mono text-[11px] leading-tight">
          <p className="text-center text-sm font-bold">{S.store_name || brand.name}</p>
          <p className="text-center">{branch ? `${branch.name} branch${branch.address ? ' - ' + branch.address : ''}` : (S.store_address || brand.address)}</p>
          <p className="text-center">{S.store_phone || import.meta.env.VITE_STORE_PHONE}</p>
          <hr className="my-1 border-dashed" />
          <p>Receipt: {r.receipt_no || `LOCAL-${r.uuid.slice(0, 8).toUpperCase()}`}</p>
          <p>Date: {new Date(r.sold_at).toLocaleString('en-NG')}</p>
          <p>Cashier: {r.cashier}</p>
          <hr className="my-1 border-dashed" />
          {r.lines.map((i) => <div key={i.id}><p>{i.name}</p><p className="flex justify-between"><span>{i.qty} x {naira(i.selling_price)}</span><span>{naira(i.qty * i.selling_price)}</span></p></div>)}
          <hr className="my-1 border-dashed" />
          <Row label="Subtotal" value={naira(r.subtotal)} />
          {r.discount > 0 && <Row label="Discount" value={`-${naira(r.discount)}`} />}
          <Row label="TOTAL" value={naira(r.total)} bold />
          <Row label={`Paid (${r.payment_method})`} value={naira(r.tendered)} />
          <Row label="Change" value={naira(r.change)} />
          <hr className="my-1 border-dashed" />
          <p className="text-center">{S.receipt_footer || `Thank you for shopping at ${brand.name}.`}</p>
        </div>
      </div>
    </div>
  );
}
