import { beforeEach, describe, expect, it, vi } from 'vitest';

// The till's sync rules, run against a fake IndexedDB and a fake server.
const state = { user: { id: 1 }, branch: 10, calls: [], handler: null };
vi.mock('./api', () => ({
  api: {
    post: vi.fn((url, body, opts) => { state.calls.push({ url, body, opts }); return state.handler(url, body, opts); }),
    get: vi.fn((url) => Promise.resolve({ data: url === '/sync/status' ? { server_time: new Date().toISOString() } : [] })),
  },
  getUser: () => state.user,
  getBranchId: () => state.branch,
}));

const { db } = await import('./db');
const { recordSale, syncPending, discardSale } = await import('./sync');

const sale = (n, extra = {}) => ({ uuid: `u-${n}`, items: [{ product_id: 1, qty: 1 }], payment_method: 'cash', tendered: 1000, sold_at: new Date().toISOString(), ...extra });
const queue = (n, extra = {}) => db.sales.put({ ...sale(n), status: 'pending', attempts: 0, branch_id: 10, user_id: 1, ...extra });
const answer = (status, message = null) => (url, body) => Promise.resolve({ data: (body.sales || []).map((s) => ({ uuid: s.uuid, status, receipt_no: status === 'rejected' ? undefined : `R-${s.uuid}`, message })) });
const httpError = (status, message) => Object.assign(new Error('http'), { response: { status, data: { message } } });

beforeEach(async () => {
  await db.sales.clear();
  await db.products.clear();
  state.user = { id: 1 }; state.branch = 10; state.calls = [];
  localStorage.clear();
  localStorage.setItem('cache_owner', '1:10');
  state.handler = answer('synced');
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
});

describe('syncPending', () => {
  it('marks a refused sale as rejected and never sends it again', async () => {
    await queue(1);
    state.handler = answer('rejected', 'Product #1 is not available in this branch.');
    await syncPending();
    expect((await db.sales.get('u-1')).status).toBe('rejected');
    state.calls = [];
    await syncPending();
    expect(state.calls.filter((c) => c.url === '/sales/sync')).toHaveLength(0);
  });

  it('keeps retrying a temporary failure, then stops after 5 tries and asks for attention', async () => {
    await queue(1);
    state.handler = answer('retry', 'Server error, will retry.');
    for (let i = 0; i < 4; i++) await syncPending();
    expect((await db.sales.get('u-1')).status).toBe('pending');
    await syncPending();
    const s = await db.sales.get('u-1');
    expect(s.status).toBe('attention');
    expect(s.attempts).toBe(5);
  });

  it('rejects the whole batch when the server refuses the request itself (for example branch access removed)', async () => {
    await queue(1); await queue(2);
    state.handler = () => Promise.reject(httpError(403, 'You do not have access to this branch.'));
    await syncPending();
    expect((await db.sales.toArray()).map((s) => s.status)).toEqual(['rejected', 'rejected']);
  });

  it('leaves sales pending when the server is unreachable or erroring', async () => {
    await queue(1);
    state.handler = () => Promise.reject(Object.assign(new Error('network'), {}));
    await syncPending();
    state.handler = () => Promise.reject(httpError(503, 'down'));
    await syncPending();
    expect((await db.sales.get('u-1')).status).toBe('pending');
  });

  it('sends at most 25 sales per request', async () => {
    for (let i = 0; i < 30; i++) await queue(i);
    await syncPending();
    const sizes = state.calls.filter((c) => c.url === '/sales/sync').map((c) => c.body.sales.length);
    expect(sizes).toEqual([25, 5]);
    expect((await db.sales.where('status').equals('synced').count())).toBe(30);
  });

  it('only sends the signed-in user\'s sales, one request per branch with that branch named', async () => {
    await queue(1);                                   // user 1, branch 10
    await queue(2, { branch_id: 20 });                // user 1, other branch
    await queue(3, { user_id: 2 });                   // someone else
    await syncPending();
    const sync = state.calls.filter((c) => c.url === '/sales/sync');
    expect(sync.map((c) => c.opts.headers['X-Branch-Id']).sort()).toEqual(['10', '20']);
    expect(sync.flatMap((c) => c.body.sales.map((s) => s.uuid)).sort()).toEqual(['u-1', 'u-2']);
    expect((await db.sales.get('u-3')).status).toBe('pending');
  });

  it('never guesses a branch for a sale that has none', async () => {
    await queue(1, { branch_id: undefined });
    await syncPending();
    expect((await db.sales.get('u-1')).status).toBe('attention');
    expect(state.calls.filter((c) => c.url === '/sales/sync')).toHaveLength(0);
  });

  it('does not put client prices or discount flags on the wire', async () => {
    await queue(1, { items: [{ product_id: 1, qty: 1, unit_price: 1 }], offline: true, discount: 500, redeem_points: 50 });
    await syncPending();
    const sent = state.calls.find((c) => c.url === '/sales/sync').body.sales[0];
    expect(Object.keys(sent).sort()).toEqual(['bank_account_id', 'customer_id', 'items', 'payment_method', 'payment_reference', 'sold_at', 'tendered', 'uuid']);
  });
});

describe('recordSale', () => {
  beforeEach(async () => { await db.products.put({ id: 1, name: 'Rice', quantity: 10, selling_price: 100 }); });

  it('refuses to sell from a product list that belongs to another branch', async () => {
    localStorage.setItem('cache_owner', '1:20');
    await expect(recordSale(sale(1))).rejects.toThrow(/different branch/);
    expect(await db.sales.count()).toBe(0);
  });

  it('does not queue a sale the server refused while online', async () => {
    state.handler = () => Promise.reject(httpError(422, 'Insufficient stock'));
    await expect(recordSale(sale(1))).rejects.toBeTruthy();
    expect(await db.sales.count()).toBe(0);
    expect((await db.products.get(1)).quantity).toBe(10);
  });

  it('queues the sale and reduces the local stock when the server cannot be reached', async () => {
    state.handler = () => Promise.reject(Object.assign(new Error('network'), {}));
    await recordSale(sale(1, { redeem_points: 30 }));
    const s = await db.sales.get('u-1');
    expect(s).toMatchObject({ status: 'pending', branch_id: 10, user_id: 1, offline: true });
    expect(s.redeem_points).toBeUndefined();
    expect((await db.products.get(1)).quantity).toBe(9);
  });

  it('records an online sale as synced with the server receipt number', async () => {
    state.handler = (url) => Promise.resolve({ data: { receipt_no: 'IBD-000001', items: [] } });
    const data = await recordSale(sale(1));
    expect(data.receipt_no).toBe('IBD-000001');
    expect((await db.sales.get('u-1')).status).toBe('synced');
  });
});

describe('discardSale', () => {
  it('removes a sale from the device', async () => {
    await queue(1, { status: 'rejected' });
    await discardSale('u-1');
    expect(await db.sales.count()).toBe(0);
  });
});
