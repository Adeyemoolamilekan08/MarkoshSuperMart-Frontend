import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Minus, Plus, Printer, Search, Tag, Trash2, X } from 'lucide-react';
import { api, can, errorText, getBranch, getUser, naira } from '../api';
import { db } from '../db';
import { recordSale } from '../sync';
import { brand } from '../brand';
import { priceLine } from '../pricing';

const uuid = () => crypto.randomUUID?.() ?? 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); });

export default function Pos() {
  const user = getUser();
  const [q, setQ] = useState('');
  const [cart, setCart] = useState([]);
  const [method, setMethod] = useState('cash');
  const [reference, setReference] = useState('');
  // Bank accounts that receive transfers for this branch. Cached so the choice still works offline.
  const readBanks = () => { try { return JSON.parse(localStorage.getItem('bank_accounts') || '[]'); } catch { return []; } };
  const [banks, setBanks] = useState(readBanks);
  const [bankId, setBankId] = useState(() => localStorage.getItem('last_bank') || '');
  useEffect(() => {
    api.get('/bank-accounts').then((r) => { localStorage.setItem('bank_accounts', JSON.stringify(r.data)); setBanks(r.data); }).catch(() => {});
  }, []);
  const bankLabel = (b) => `${b.bank_name} ending ${b.account_number.slice(-4)}`;
  const [tendered, setTendered] = useState('');
  const [editing, setEditing] = useState(null); // product id whose discount box is open
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');
  const [customer, setCustomer] = useState(null);   // { id, name, phone, loyalty_points }
  const [custQ, setCustQ] = useState('');
  const [found, setFound] = useState([]);
  const [redeem, setRedeem] = useState('');
  const [needShift, setNeedShift] = useState(false); // online and the cashier has no open cash shift

  useEffect(() => {
    if (!navigator.onLine) return; // offline: the server places the sale in the shift that was open at that time
    api.get('/shifts/current').then((r) => setNeedShift(r.data.required && !r.data.shift)).catch(() => {});
  }, [receipt]);

  const products = useLiveQuery(() => db.products.toArray(), [], []);
  const shown = products.filter((p) => `${p.name} ${p.sku}`.toLowerCase().includes(q.toLowerCase())).slice(0, 60);

  const canDiscount = can('discount.apply');
  const branch = getBranch();
  const priced = cart.map((i) => ({ ...i, ...priceLine(i) }));
  const subtotal = priced.reduce((s, i) => s + i.gross, 0);
  const disc = priced.reduce((s, i) => s + i.discount, 0);
  const S = JSON.parse(localStorage.getItem('settings') || '{}');
  const loyaltyOn = S.loyalty_enabled === '1';
  const pointValue = Number(S.loyalty_point_value) || 1;
  const earnPer = Number(S.loyalty_earn_per) || 100;
  const maxPoints = customer && loyaltyOn && navigator.onLine ? Math.min(customer.loyalty_points, Math.floor((subtotal - disc) / pointValue)) : 0;
  const points = Math.max(0, Math.min(Number(redeem) || 0, maxPoints));
  const loyaltyDisc = points * pointValue;
  const total = subtotal - disc - loyaltyDisc;
  const willEarn = customer && loyaltyOn ? Math.floor(total / earnPer) : 0;
  const setManual = (id, manual) => setCart((c) => c.map((i) => (i.id === id ? { ...i, manual } : i)));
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

  useEffect(() => {
    if (custQ.trim().length < 2 || !navigator.onLine) return setFound([]);
    const t = setTimeout(() => api.get('/customers', { params: { search: custQ.trim() } }).then((r) => setFound(r.data.data)).catch(() => setFound([])), 250);
    return () => clearTimeout(t);
  }, [custQ]);

  const checkout = async () => {
    if (!cart.length) return;
    if (paid < total) return setError('Amount tendered is less than the total.');
    if (method === 'transfer' && banks.length > 0 && !banks.some((b) => String(b.id) === String(bankId))) return setError('Choose the bank account the transfer was paid into.');
    setError('');
    const sale = {
      uuid: uuid(),
      items: cart.map((i) => ({ product_id: i.id, qty: i.qty, ...(i.manual?.value > 0 ? { discount: { type: i.manual.type, value: Number(i.manual.value) } } : {}) })),
      payment_method: method, tendered: paid, ...(method !== 'cash' && reference.trim() ? { payment_reference: reference.trim() } : {}),
      ...(method === 'transfer' && bankId ? { bank_account_id: Number(bankId) } : {}),
      sold_at: new Date().toISOString(), offline: !navigator.onLine,
      ...(customer ? { customer_id: customer.id } : {}), ...(points > 0 ? { redeem_points: points } : {}),
    };
    let server;
    try { server = await recordSale(sale); } catch (e) { return setError(errorText(e)); } // the server refused the sale: nothing was saved, the cart is kept
    const saved = await db.sales.get(sale.uuid);
    // When the server answered, its figures are the receipt. Offline, the receipt shows the local preview.
    const lines = server ? priced.map((l) => { const it = server.items.find((x) => x.product_id === l.id); return it ? { ...l, gross: it.unit_price * it.qty, discount: Number(it.discount_amount), label: it.discount_label } : l; }) : priced;
    setReceipt({ ...saved, lines, branch: getBranch(), subtotal: server ? Number(server.subtotal) : subtotal, discount: server ? Number(server.discount) : disc,
      loyalty_discount: server ? Number(server.loyalty_discount) : 0, total: server ? Number(server.total) : total, change: server ? Number(server.change_due) : paid - total,
      receipt_no: server?.receipt_no, sold_at: server?.sold_at ?? sale.sold_at, cashier: user.name,
      customer: server?.customer ?? null, points_earned: server?.points_earned ?? 0, points_redeemed: server?.points_redeemed ?? 0 });
    setCart([]); setTendered(''); setReference(''); setEditing(null); setCustomer(null); setRedeem(''); setCustQ('');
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
        <div className="space-y-1 text-sm">
          {customer ? (
            <div className="flex items-center justify-between rounded bg-teal-50 p-2">
              <span>{customer.name} · {customer.phone}{loyaltyOn && ` · ${customer.loyalty_points} pts`}</span>
              <button className="btn-ghost p-1" onClick={() => { setCustomer(null); setRedeem(''); }}><X size={14} /></button>
            </div>
          ) : navigator.onLine && (
            <div className="relative">
              <input className="input" placeholder="Customer name or phone (optional)" value={custQ} onChange={(e) => setCustQ(e.target.value)} />
              {found.length > 0 && <div className="absolute z-10 mt-1 w-full rounded border border-slate-200 bg-white shadow">
                {found.map((c) => <button key={c.id} className="block w-full px-3 py-2 text-left hover:bg-slate-50" onClick={() => { setCustomer(c); setFound([]); setCustQ(''); }}>{c.name} · {c.phone}</button>)}
              </div>}
            </div>
          )}
        </div>
        {needShift && <p className="rounded bg-amber-50 p-2 text-sm text-amber-800">Open your cash shift before selling. <Link className="underline" to="/shift">Open shift</Link></p>}
        {cart.length === 0 && <p className="text-sm text-slate-400">Select products to start a sale.</p>}
        {priced.map((i) => (
          <div key={i.id} className="space-y-1 text-sm">
            <div className="flex items-center gap-2">
              <span className="flex-1 truncate">{i.name}</span>
              <button className="btn-ghost p-1" onClick={() => change(i.id, -1)}><Minus size={14} /></button>
              <span className="w-6 text-center">{i.qty}</span>
              <button className="btn-ghost p-1" onClick={() => change(i.id, 1)}><Plus size={14} /></button>
              <span className="w-24 text-right">
                {i.discount > 0 && <span className="block text-xs text-slate-400 line-through">{naira(i.gross)}</span>}
                {naira(i.net)}
              </span>
              <button onClick={() => setCart(cart.filter((c) => c.id !== i.id))}><Trash2 size={14} className="text-red-600" /></button>
            </div>
            {i.discount > 0 && <p className="flex items-center gap-1 text-xs text-emerald-700"><Tag size={12} /> {i.label}: -{naira(i.discount)}</p>}
            {canDiscount && (editing === i.id ? (
              <div className="flex gap-1">
                <select className="input w-auto py-1" value={i.manual?.type || 'percent'} onChange={(e) => setManual(i.id, { type: e.target.value, value: i.manual?.value || '' })}>
                  <option value="percent">%</option><option value="fixed">₦ each</option><option value="amount">₦ total</option>
                </select>
                <input className="input py-1" type="number" min="0" placeholder="Discount" value={i.manual?.value || ''} onChange={(e) => setManual(i.id, { type: i.manual?.type || 'percent', value: e.target.value })} autoFocus />
                <button className="btn-ghost p-1" onClick={() => { setManual(i.id, null); setEditing(null); }}><X size={14} /></button>
              </div>
            ) : <button className="text-xs text-teal-700 underline" onClick={() => setEditing(i.id)}>{i.manual?.value > 0 ? 'Edit discount' : 'Discount this item'}</button>)}
          </div>
        ))}
        <div className="space-y-2 border-t border-slate-200 pt-3 text-sm">
          <Row label="Subtotal" value={naira(subtotal)} />
          {disc > 0 && <Row label="Discounts" value={`-${naira(disc)}`} />}
          {customer && loyaltyOn && maxPoints > 0 && <div className="flex items-center justify-between"><span>Use points (max {maxPoints})</span><input className="input w-28" type="number" min="0" max={maxPoints} value={redeem} onChange={(e) => setRedeem(e.target.value)} /></div>}
          {loyaltyDisc > 0 && <Row label="Points used" value={`-${naira(loyaltyDisc)}`} />}
          {willEarn > 0 && <p className="text-xs text-teal-700">Customer earns {willEarn} points on this sale.</p>}
          <Row label="Total" value={naira(total)} bold />
          <select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="cash">Cash</option><option value="transfer">Bank transfer</option><option value="card">Card</option>
          </select>
          {method === 'transfer' && banks.length > 0 && (
            <select className="input" aria-label="Bank account" value={bankId} onChange={(e) => { setBankId(e.target.value); try { localStorage.setItem('last_bank', e.target.value); } catch { /* optional */ } }}>
              <option value="">Which bank received it?</option>
              {banks.map((b) => <option key={b.id} value={b.id}>{bankLabel(b)}</option>)}
            </select>
          )}
          {method !== 'cash' && <input className="input" placeholder={method === 'card' ? 'Card approval / RRN code' : 'Transfer reference or sender name'} value={reference} onChange={(e) => setReference(e.target.value)} maxLength={80} />}
          {method === 'cash' && <input className="input" type="number" min="0" placeholder="Amount tendered" value={tendered} onChange={(e) => setTendered(e.target.value)} />}
          {method === 'cash' && paid >= total && total > 0 && <Row label="Change" value={naira(paid - total)} />}
        </div>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button className="btn w-full" onClick={checkout} disabled={!cart.length || needShift}>Complete sale</button>
      </section>

      {receipt && <ReceiptModal r={receipt} onClose={() => setReceipt(null)} />}
    </div>
  );
}

const Row = ({ label, value, bold }) => <div className={`flex justify-between ${bold ? 'text-base font-semibold' : ''}`}><span>{label}</span><span>{value}</span></div>;

function ReceiptModal({ r, onClose }) {
  const branch = r.branch;
  // Each branch prints its own shop name; Settings is the fallback.
  const shopName = branch?.receipt_name || S.store_name || brand.name;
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
          <p className="text-center text-sm font-bold">{shopName}</p>
          <p className="text-center">{branch ? `${branch.name} branch${branch.address ? ' - ' + branch.address : ''}` : (S.store_address || brand.address)}</p>
          <p className="text-center">{branch?.phone || S.store_phone || import.meta.env.VITE_STORE_PHONE}</p>
          <hr className="my-1 border-dashed" />
          <p>Receipt: {r.receipt_no || `LOCAL-${r.uuid.slice(0, 8).toUpperCase()}`}</p>
          <p>Date: {new Date(r.sold_at).toLocaleString('en-NG')}</p>
          <p>Cashier: {r.cashier}</p>
          {r.customer && <p>Customer: {r.customer.name}</p>}
          <hr className="my-1 border-dashed" />
          {r.lines.map((i) => (
            <div key={i.id}>
              <p>{i.name}</p>
              <p className="flex justify-between"><span>{i.qty} x {naira(i.selling_price)}</span><span>{naira(i.gross)}</span></p>
              {i.discount > 0 && <p className="flex justify-between"><span>  {i.label}</span><span>-{naira(i.discount)}</span></p>}
            </div>
          ))}
          <hr className="my-1 border-dashed" />
          <Row label="Subtotal" value={naira(r.subtotal)} />
          {r.discount > 0 && <Row label="Total discount" value={`-${naira(r.discount)}`} />}
          {r.loyalty_discount > 0 && <Row label={`Points used (${r.points_redeemed})`} value={`-${naira(r.loyalty_discount)}`} />}
          <Row label="TOTAL" value={naira(r.total)} bold />
          <Row label={`Paid (${r.payment_method})`} value={naira(r.tendered)} />
          <Row label="Change" value={naira(r.change)} />
          {r.customer && (r.points_earned > 0 || r.points_redeemed > 0) && <p>Points: +{r.points_earned} earned · balance {r.customer.loyalty_points}</p>}
          <hr className="my-1 border-dashed" />
          <p className="text-center">{S.receipt_footer || `Thank you for shopping at ${shopName}.`}</p>
        </div>
      </div>
    </div>
  );
}
