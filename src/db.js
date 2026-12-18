import Dexie from 'dexie';

export const db = new Dexie('supermarket');
db.version(1).stores({
  products: 'id, sku, name, category_id',
  sales: 'uuid, status, created_at', // status: pending | synced | conflict | failed
});

// Version 2: queued sales can be found by branch and by user. Status words are now
//   pending   - waiting to be sent        synced    - recorded by the server
//   conflict  - recorded, a manager must review it
//   rejected  - the server will never accept it; needs attention (discard or hand to a manager)
//   attention - this device cannot send it safely (no branch recorded, or it keeps failing)
db.version(2).stores({
  products: 'id, sku, name, category_id',
  sales: 'uuid, status, created_at, branch_id, user_id',
}).upgrade((tx) => tx.table('sales').toCollection().modify((s) => {
  s.attempts = s.attempts || 0;
  if (s.status === 'failed') s.status = 'rejected';
  // A sale with no recorded branch is never guessed at: sending it to the wrong branch would put money in the wrong books.
  if (['pending', 'rejected'].includes(s.status) && !s.branch_id) { s.status = 'attention'; s.message = 'Made before branches existed. Ask the owner to enter it by hand.'; }
}));
