import {
  Router
} from 'express';

import rateLimit from 'express-rate-limit';
import { getPublicShared, recordSharedPageView, requestSharedVerification, verifyShared } from '../controllers/sharedWishlistController.js';

import {
  recordPageView,
  getPublicWish,
  getPublicWishes,
  getPrivateReservation,
  requestEmailVerification,
  verifyReservation
} from '../controllers/publicController.js';

const router =
  Router();

/*
 * Normal public GET requests.
 */
router.post('/page-views', rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false }), recordPageView);
router.get('/wishes', getPublicWishes);
router.get('/shared-wishlists/:code', getPublicShared);
router.post('/shared-wishlists/:code/page-view', rateLimit({ windowMs: 60000, limit: 120 }), recordSharedPageView);
router.post('/shared-wishlists/:code/request-verification', rateLimit({ windowMs: 900000, limit: 5 }), requestSharedVerification);
router.post('/shared-wishlists/:code/verify-reservation', rateLimit({ windowMs: 900000, limit: 20 }), verifyShared);
router.post('/reservation/view', getPrivateReservation);

router.get(
  '/wishes/:code',
  getPublicWish
);

/*
 * Restrict how frequently a person can request
 * verification emails from one IP address.
 */
const verificationRequestLimiter =
  rateLimit({
    windowMs:
      15 *
      60 *
      1000,

    limit: 5,

    standardHeaders:
      true,

    legacyHeaders:
      false,

    message: {
      message:
        'Too many verification requests. Please wait a few minutes and try again.'
    }
  });

/*
 * Allow several OTP attempts while still
 * protecting the endpoint against abuse.
 */
const verificationAttemptLimiter =
  rateLimit({
    windowMs:
      15 *
      60 *
      1000,

    limit: 20,

    standardHeaders:
      true,

    legacyHeaders:
      false,

    message: {
      message:
        'Too many verification attempts. Please wait a few minutes and try again.'
    }
  });

router.post(
  '/wishes/:code/request-verification',
  verificationRequestLimiter,
  requestEmailVerification
);

router.post(
  '/wishes/:code/verify-reservation',
  verificationAttemptLimiter,
  verifyReservation
);

export default router;
