import test from 'node:test';
import assert from 'node:assert/strict';
import Wish from '../src/models/Wish.js';
import Campaign from '../src/models/Campaign.js';
import SharedWishlist from '../src/models/SharedWishlist.js';
import SharedWishlistItem from '../src/models/SharedWishlistItem.js';
import { getPublicWishes } from '../src/controllers/publicController.js';
import express from 'express';
import publicRoutes from '../src/routes/publicRoutes.js';

test('gallery limits publication and campaign visibility and omits private fields', async (t) => {
  const campaign = { _id: 'campaign', name: 'Christmas', status: 'active', startDate: new Date(0), deadline: new Date('2099-12-31') };
  const wish = { ornamentCode: 'ABC', nickname: 'Joy', wishItems: ['Books'], status: 'available', campaign, donor: { email: 'private@example.com' }, history: ['private'], partnerFoundation: 'private' };
  let filter;
  t.mock.method(SharedWishlist, 'find', () => ({ select() { return this; }, lean: async () => [] }));
  t.mock.method(SharedWishlistItem, 'find', () => ({ select() { return this; }, lean: async () => [] }));
  t.mock.method(Campaign, 'find', (query) => {
    assert.equal(query.status, 'active');
    assert.ok(query.deadline.$gte instanceof Date);
    return { select: async () => [campaign] };
  });
  t.mock.method(Wish, 'find', (query) => {
    if (query.reservationExpiresAt) return Promise.resolve([]);
    filter = query;
    const chain = {
      select() { return this; }, populate() { return this; }, sort() { return Promise.resolve([wish]); },
    };
    return chain;
  });
  let payload;
  await getPublicWishes({ query: { page: '1' } }, { json(value) { payload = value; } });
  assert.equal(filter.isPublished, true);
  assert.deepEqual(filter.campaign, { $in: ['campaign'] });
  assert.deepEqual(filter.status.$in, ['available', 'reserved', 'granted']);
  assert.equal(payload.pages, 1);
  assert.equal(payload.wishes[0].nickname, 'Joy');
  for (const field of ['donor', 'history', 'partnerFoundation', 'organization', '_id']) assert.equal(field in payload.wishes[0], false);
  const app = express();
  app.use('/api/public', publicRoutes);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/public/wishes?page=1`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.wishes[0].nickname, 'Joy');
    assert.equal(body.page, 1);
    const reserved = await fetch(`http://127.0.0.1:${server.address().port}/api/public/wishes?status=reserved`);
    assert.equal(reserved.status, 200);
    assert.equal(filter.status, 'reserved');
    const invalid = await fetch(`http://127.0.0.1:${server.address().port}/api/public/wishes?status=paused`);
    assert.equal(invalid.status, 200);
    assert.deepEqual(filter.status.$in, ['available', 'reserved', 'granted']);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('gallery shows one shared parent card with its aggregate availability', async t => {
  const campaign = { _id: 'campaign', name: 'Christmas', status: 'active', startDate: new Date(0), deadline: new Date('2099-12-31') };
  t.mock.method(Campaign, 'find', () => ({ select: async () => [campaign] }));
  t.mock.method(Wish, 'find', query => query.reservationExpiresAt ? Promise.resolve([]) : ({ select() { return this; }, populate() { return this; }, sort: async () => [] }));
  t.mock.method(SharedWishlist, 'find', () => ({ select() { return this; }, lean: async () => [{ _id: 'parent', code: 'ORG', name: 'Group', description: '', createdAt: new Date() }] }));
  t.mock.method(SharedWishlistItem, 'find', () => ({ select() { return this; }, lean: async () => [{ wishlist: 'parent', totalSlots: 10, reservedSlots: 2, grantedSlots: 3, quantity: 1, unit: 'gift' }, { wishlist: 'parent', totalSlots: 4, reservedSlots: 0, grantedSlots: 0, quantity: 1, unit: 'gift' }] }));
  let body;
  await getPublicWishes({ query: { status: 'available' } }, { json(value) { body = value; } });
  assert.equal(body.total, 1);
  assert.equal(body.wishes[0].type, 'shared');
  assert.equal(body.wishes[0].availableSlots, 9);
  await getPublicWishes({ query: { status: 'reserved' } }, { json(value) { body = value; } });
  assert.equal(body.total, 0);
});
