import express from 'express';
import { listShared, createShared, getSharedAdmin, updateShared, updateSharedPhoto, saveItem, changeSharedLine, extendSharedDeadline } from '../controllers/sharedWishlistController.js';

import {
  protect,
  adminOnly
} from '../middleware/auth.js';

import {
  createCampaign,
  listCampaigns,
  getCampaign,
  updateCampaign,
  activateCampaign,
  completeCampaign,
  archiveCampaign,
  getActiveCampaign
} from '../controllers/campaignController.js';

import {
  dashboard,
  createWish,
  listWishes,
  getWish,
  updateWish,
  changeStatus,
  extendDeadline,
  qrPng,
  deleteWish
} from '../controllers/officerController.js';

const router =
  express.Router();

router.use(
  protect
);
router.get('/shared-wishlists', listShared);
router.post('/shared-wishlists', adminOnly, createShared);
router.get('/shared-wishlists/:id', getSharedAdmin);
router.patch('/shared-wishlists/:id', adminOnly, updateShared);
router.post('/shared-wishlists/:id/photos', adminOnly, updateSharedPhoto);
router.post('/shared-wishlists/:id/items', adminOnly, saveItem);
router.put('/shared-wishlists/:id/items/:itemId', adminOnly, saveItem);
router.post('/shared-wishlists/:id/reservations/:reservationId/lines/:lineId', changeSharedLine);
router.patch('/shared-wishlists/:id/reservations/:reservationId/deadline', extendSharedDeadline);

/*
 * Dashboard
 */
router.get(
  '/dashboard',
  dashboard
);

/*
 * Campaigns
 */
router.get(
  '/campaigns',
  listCampaigns
);

router.get(
  '/campaigns/active',
  getActiveCampaign
);

router.get(
  '/campaigns/:id',
  getCampaign
);

router.post(
  '/campaigns',
  adminOnly,
  createCampaign
);

router.patch(
  '/campaigns/:id',
  adminOnly,
  updateCampaign
);

router.patch(
  '/campaigns/:id/activate',
  adminOnly,
  activateCampaign
);

router.patch(
  '/campaigns/:id/complete',
  adminOnly,
  completeCampaign
);

router.patch(
  '/campaigns/:id/archive',
  adminOnly,
  archiveCampaign
);

/*
 * Wishes
 */
router.get(
  '/wishes',
  listWishes
);

router.post(
  '/wishes',
  createWish
);

router.get(
  '/wishes/:id',
  getWish
);

router.patch(
  '/wishes/:id',
  updateWish
);

router.patch(
  '/wishes/:id/status',
  changeStatus
);

router.patch(
  '/wishes/:id/deadline',
  extendDeadline
);

router.get(
  '/wishes/:id/qr',
  qrPng
);

router.delete(
  '/wishes/:id',
  deleteWish
);

export default router;
