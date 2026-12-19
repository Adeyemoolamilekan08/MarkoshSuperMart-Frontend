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
    localStorage.removeItem('bank_accounts'); // another branch's accounts must never be offered at this till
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
  api.get('/bank-accounts').then((r) => localStorage.setItem('bank_accounts', JSON.stringify(r.data))).catch(() => {});
  api.get('/settings').then((r) => localStorage.setItem('settings', JSON.stringify(r.data))).catch(() => {});
}

const owner = () => { const u = getUser(); return u ? `${u.id}:${getBranchId() ?? 'all'}` : ''; };
const fail = (msg) => Object.assign(new Error(msg), { localMessage: msg });

/**
 * Online: the sale goes to the strict endpoint (stock, shift and points are checked now, and the cashier sees any problem at once).
 * A sale the server rejects is NOT queued. Offline, or if the server cannot be reached: the sale is saved locally and sent later
 * (the server de-duplicates by uuid, so a sale that did reach the server before the connection dropped is never counted twice).
 */
export async function recordSale(sale) {
  // The product list on this screen must belong to this user in this branch. If another tab switched branch, stop here.
  if (localStorage.getItem('cache_owner') !== owner()) throw fail('The product list on this screen belongs to a different branch or user. Reload the page and try again.');
  const stamp = { branch_id: getBranchId(), user_id: getUser()?.id, created_at: new Date().toISOString(), cache_owner: owner() };
  if (!stamp.branch_id) throw fail('Choose a branch before selling.');
  if (navigator.onLine) {
    try {
      const { uuid, items, payment_method, tendered, customer_id, redeem_points, payment_reference, bank_account_id } = sale;
      const { data } = await api.post('/sales', { uuid, items, payment_method, tendered, customer_id, redeem_points, payment_reference, bank_account_id });
      await db.sales.put({ ...sale, ...stamp, status: 'synced', receipt_no: data.receipt_no });
      refreshProducts().catch(() => {});
      return data;
    } catch (e) {
      if (e.response && e.response.status < 500 && e.response.status !== 429) throw e; // refused by the server: tell the cashier
    }
  }
  const { redeem_points, ...queued } = sale; // points can only be redeemed against a live balance
  await db.sales.put({ ...queued, ...stamp, offline: true, status: 'pending', attempts: 0 });
  for (const item of sale.items) {
    await db.products.where('id').equals(item.product_id).modify((p) => { p.quantity -= item.qty; });
  }
  syncPending();
  return null;
}

/** Sales of the signed-in user that are still waiting (pending), in any branch. */
export const queuedFor = (userId) => db.sales.where('status').equals('pending').filter((s) => s.user_id === userId).count();

/** Throws away a sale the server refused or this device cannot send. The cashier must confirm first. */
export const discardSale = (uuid) => db.sales.delete(uuid);

const CHUNK = 25;      // the server accepts at most 100 per request; smaller requests mean one bad batch cannot block the rest
const MAX_ATTEMPTS = 5; // after this many server errors a sale stops retrying and is shown as needing attention

/**
 * Runs on startup, on reconnect and from the Sync button. Safe to retry: the server dedupes by uuid.
 * Every sale ends up in one of: synced, conflict (recorded, manager reviews), rejected (never retried, shown to the cashier),
 * or stays pending for a temporary problem. A sale that can never succeed is never retried forever.
 */
export async function syncPending() {
  if (running || !navigator.onLine) return;
  running = true;
  try {
    const me = getUser();
    // Only this user's sales are sent now. Another user's queued sales stay held until that user signs in.
    const queue = (await db.sales.where('status').equals('pending').toArray()).filter((s) => s.user_id === me?.id);
    // Sales are sent in one request per branch, with that branch named, so branches are never mixed.
    const byBranch = new Map();
    for (const s of queue) {
      if (!s.branch_id) { await db.sales.update(s.uuid, { status: 'attention', message: 'No branch was recorded for this sale.' }); continue; }
      byBranch.set(s.branch_id, [...(byBranch.get(s.branch_id) ?? []), s]);
    }
    for (const [branchId, sales] of byBranch) {
      for (let i = 0; i < sales.length; i += CHUNK) {
        const chunk = sales.slice(i, i + CHUNK);
        const payload = chunk.map(({ uuid, items, payment_method, tendered, sold_at, customer_id, payment_reference, bank_account_id }) => ({ uuid, items, payment_method, tendered, sold_at, customer_id, payment_reference, bank_account_id }));
        let data;
        try {
          ({ data } = await api.post('/sales/sync', { sales: payload }, { headers: { 'X-Branch-Id': String(branchId) } }));
        } catch (e) {
          const code = e.response?.status;
          if (!code || code === 401 || code === 429 || code >= 500) throw e; // offline, signed out or server trouble: try again later
          // The server refused the whole request for good (no access to that branch, bad data...): none of these can ever be sent.
          const message = e.response?.data?.message || 'The server refused these sales.';
          for (const s of chunk) await db.sales.update(s.uuid, { status: 'rejected', message });
          continue;
        }
        for (const r of data) {
          const row = await db.sales.get(r.uuid);
          if (!row) continue;
          if (r.status === 'retry') {
            const attempts = (row.attempts || 0) + 1;
            await db.sales.update(r.uuid, attempts >= MAX_ATTEMPTS ? { status: 'attention', attempts, message: 'The server keeps failing on this sale. Tell a manager.' } : { attempts, message: r.message });
          } else {
            await db.sales.update(r.uuid, { status: r.status, receipt_no: r.receipt_no, message: r.message });
          }
        }
      }
    }
    await refreshProducts();
    checkClock();
  } catch {
    // network or server down: the queue stays as it is and is retried later
  } finally {
    running = false;
  }
}

/** A wrong clock on the till makes offline sales land in the wrong shift and day. Compare with the server and warn. */
export async function checkClock() {
  try {
    const { data } = await api.get('/sync/status');
    const skew = Math.round((Date.now() - new Date(data.server_time).getTime()) / 1000);
    localStorage.setItem('clock_skew', String(skew));
    window.dispatchEvent(new Event('clock-checked'));
    return data;
  } catch { return null; }
}
