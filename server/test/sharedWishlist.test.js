import test from 'node:test';
import assert from 'node:assert/strict';
import SharedWishlist from '../src/models/SharedWishlist.js';
import SharedWishlistItem from '../src/models/SharedWishlistItem.js';
import { saveItem, updateShared } from '../src/controllers/sharedWishlistController.js';
import express from 'express';
import officerRoutes from '../src/routes/officerRoutes.js';

test('shared management requires an officer session', async () => {
  const app = express(); app.use(express.json()); app.use('/officer', officerRoutes);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/officer/shared-wishlists`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Test' }) });
    assert.equal(response.status, 401);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('slot count cannot be reduced below active and granted commitments', async t => {
  t.mock.method(SharedWishlist, 'findById', async () => ({ _id: 'wishlist' }));
  let filter;
  t.mock.method(SharedWishlistItem, 'findOneAndUpdate', async query => { filter = query; return null; });
  await assert.rejects(saveItem({ params: { id: 'wishlist', itemId: 'item' }, body: { name: 'Food', quantity: 2, unit: 'kg', totalSlots: 1 } }, {}), error => error.status === 409);
  assert.deepEqual(filter.$expr, { $lte: [{ $add: ['$reservedSlots', '$grantedSlots'] }, 1] });
});

test('shared beneficiary updates preserve duplicate names', async t => {
  const first = { _id: 'aaaaaaaaaaaaaaaaaaaaaaaa', name: 'Browny', category: 'Dogs', image: '' };
  const second = { _id: 'bbbbbbbbbbbbbbbbbbbbbbbb', name: 'Browny', category: 'Dogs', image: '' };
  const beneficiaries = [first, second]; beneficiaries.id = id => beneficiaries.find(b => b._id === id);
  const wishlist = { beneficiaries, save: async () => {} };
  t.mock.method(SharedWishlist, 'findById', async () => wishlist);
  await updateShared({ params: { id: 'wishlist' }, body: { beneficiaries: [first, second].map(({ _id, name, category }) => ({ _id, name, category })) } }, { json() {} });
  assert.equal(wishlist.beneficiaries.length, 2);
  assert.equal(wishlist.beneficiaries[0].name, 'Browny');
  assert.equal(wishlist.beneficiaries[1].name, 'Browny');
  assert.notEqual(wishlist.beneficiaries[0]._id, wishlist.beneficiaries[1]._id);
});
