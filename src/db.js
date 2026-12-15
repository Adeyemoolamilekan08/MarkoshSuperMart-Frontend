import Dexie from 'dexie';

export const db = new Dexie('supermarket');
db.version(1).stores({
  products: 'id, sku, name, category_id',
  sales: 'uuid, status, created_at', // status: pending | synced | conflict | failed
});
