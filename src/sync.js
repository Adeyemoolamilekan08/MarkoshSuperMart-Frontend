import { useEffect, useState } from 'react';
import { api } from './api';
import { db } from './db';

let running = false;

export const useOnline = () => {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return online;
};

/** The server is the source of truth for products: local copies are always replaced, never pushed. */
export async function refreshProducts() {
  const { data } = await api.get('/products');
  await db.transaction('rw', db.products, async () => {
    await db.products.clear();
    await db.products.bulkPut(data);
  });
  api.get('/settings').then((r) => localStorage.setItem('settings', JSON.stringify(r.data))).catch(() => {});
}

/** Saves the sale locally first, so nothing is lost, then tries to send it. */
export async function recordSale(sale) {
  await db.sales.put({ ...sale, status: 'pending', created_at: new Date().toISOString() });
  for (const item of sale.items) {
    await db.products.where('id').equals(item.product_id).modify((p) => { p.quantity -= item.qty; });
  }
  return syncPending();
}

/** Runs on startup, on reconnect and from the manual Sync button. Safe to retry: the server dedupes by uuid. */
export async function syncPending() {
  if (running || !navigator.onLine) return;
  running = true;
  try {
    const queue = await db.sales.where('status').anyOf('pending', 'failed').toArray();
    if (queue.length) {
      const payload = queue.map(({ uuid, items, payment_method, tendered, discount, sold_at, offline }) => ({ uuid, items, payment_method, tendered, discount, sold_at, offline }));
      const { data } = await api.post('/sales/sync', { sales: payload });
      for (const r of data) {
        await db.sales.update(r.uuid, { status: r.status, receipt_no: r.receipt_no, message: r.message });
      }
    }
    await refreshProducts();
  } catch {
    // network or server down: the queue stays as it is and is retried later
  } finally {
    running = false;
  }
}
