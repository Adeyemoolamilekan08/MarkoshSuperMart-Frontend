import { useEffect, useState } from 'react';
import { api, getBranchId, getUser } from './api';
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

/**
 * The product cache belongs to one user in one branch. If a different user or branch signs in on this device,
 * the old cache is thrown away so its products and prices can never be used for a sale.
 * (Queued sales are never thrown away: they keep their own branch and user and are sent as that user.)
 */
export async function ensureCacheOwner() {
  const user = getUser();
  const owner = user ? `${user.id}:${getBranchId() ?? 'all'}` : '';
  if (localStorage.getItem('cache_owner') !== owner) {
    await db.products.clear();
    localStorage.setItem('cache_owner', owner);
  }
}

/** The server is the source of truth for products: local copies are always replaced, never pushed. */
export async function refreshProducts() {
  await ensureCacheOwner();
  const { data } = await api.get('/products');
  await db.transaction('rw', db.products, async () => {
    await db.products.clear();
    await db.products.bulkPut(data);
  });
  api.get('/settings').then((r) => localStorage.setItem('settings', JSON.stringify(r.data))).catch(() => {});
}

/** Saves the sale locally first, so nothing is lost, then tries to send it. */
export async function recordSale(sale) {
  // Every queued sale is stamped with the branch and user it was made by.
  await db.sales.put({ ...sale, branch_id: getBranchId(), user_id: getUser()?.id, status: 'pending', created_at: new Date().toISOString() });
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
    const me = getUser();
    // Only this user's sales are sent now. Another user's queued sales stay held until that user signs in.
    const queue = (await db.sales.where('status').anyOf('pending', 'failed').toArray())
      .filter((s) => !s.user_id || s.user_id === me?.id);
    // Sales are sent in one request per branch, with that branch named, so branches are never mixed.
    const byBranch = new Map();
    for (const s of queue) {
      const key = s.branch_id ?? getBranchId();
      if (!key) continue;
      byBranch.set(key, [...(byBranch.get(key) ?? []), s]);
    }
    for (const [branchId, sales] of byBranch) {
      const payload = sales.map(({ uuid, items, payment_method, tendered, discount, sold_at, offline }) => ({ uuid, items, payment_method, tendered, discount, sold_at, offline }));
      const { data } = await api.post('/sales/sync', { sales: payload }, { headers: { 'X-Branch-Id': String(branchId) } });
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
