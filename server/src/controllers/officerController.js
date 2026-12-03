import QRCode from 'qrcode';
import mongoose from 'mongoose';
import Wish from '../models/Wish.js';
import PageView from '../models/PageView.js';
import SharedWishlist from '../models/SharedWishlist.js';
import SharedWishlistItem from '../models/SharedWishlistItem.js';
import SharedPageView from '../models/SharedPageView.js';
import User from '../models/User.js';
import Campaign from '../models/Campaign.js';
import { createOrnamentCode } from '../utils/codes.js';
import { cleanChildProfile } from '../utils/childProfile.js';
import { sendDeadlineUpdate, sendDonorLifecycleEmail } from '../services/notificationService.js';
import { releaseExpiredReservations } from '../services/wishService.js';

function campaignFilter(campaignId) {
  return campaignId ? { campaign: campaignId } : {};
}

export async function dashboard(req, res) {
  await releaseExpiredReservations({ deferNotifications: true });
  const { campaignId } = req.query;
  const base = campaignFilter(campaignId);
  const aggregateBase = campaignId && mongoose.isValidObjectId(campaignId)
    ? { campaign: new mongoose.Types.ObjectId(campaignId) }
    : {};
  const [total, available, reserved, granted, paused, recent, foundations] = await Promise.all([
    Wish.countDocuments(base),
    Wish.countDocuments({ ...base, status: 'available' }),
    Wish.countDocuments({ ...base, status: 'reserved' }),
    Wish.countDocuments({ ...base, status: 'granted' }),
    Wish.countDocuments({ ...base, status: 'paused' }),
    Wish.find(base)
      .populate('campaign', 'name academicPeriod status deadline')
      .sort({ updatedAt: -1 })
      .limit(8)
      .select('nickname wishItems status reservationExpiresAt updatedAt ornamentCode partnerFoundation campaign'),
    Wish.aggregate([
      { $match: aggregateBase },
      {
        $group: {
          _id: '$partnerFoundation',
          total: { $sum: 1 },
          available: { $sum: { $cond: [{ $eq: ['$status', 'available'] }, 1, 0] } },
          reserved: { $sum: { $cond: [{ $eq: ['$status', 'reserved'] }, 1, 0] } },
          granted: { $sum: { $cond: [{ $eq: ['$status', 'granted'] }, 1, 0] } },
          paused: { $sum: { $cond: [{ $eq: ['$status', 'paused'] }, 1, 0] } }
        }
      },
      { $sort: { _id: 1 } }
    ])
  ]);

  const [publicPages, wishViews] = await Promise.all([
    PageView.aggregate([{ $match: { page: { $in: ['home', 'gallery'] } } }, { $group: { _id: '$page', count: { $sum: '$count' } } }]),
    PageView.aggregate([
      { $match: { page: 'wish', ...aggregateBase } },
      { $group: { _id: '$wish', count: { $sum: '$count' } } },
      { $sort: { count: -1, _id: 1 } },
      { $lookup: { from: 'wishes', localField: '_id', foreignField: '_id', as: 'wish' } },
      { $unwind: '$wish' },
      { $project: { count: 1, nickname: '$wish.nickname', ornamentCode: '$wish.ornamentCode' } }
    ])
  ]);
  const sharedParents = await SharedWishlist.find(base).select('_id status').lean();
  const sharedViews = await SharedPageView.aggregate([{ $match: aggregateBase }, { $group: { _id: null, count: { $sum: '$count' } } }]);
  const publicIndividualCards = await Wish.countDocuments({ ...base, isPublished: true, status: { $in: ['available', 'reserved', 'granted'] } });
  const sharedItems = await SharedWishlistItem.find({ wishlist: { $in: sharedParents.map(entry => entry._id) } }).select('totalSlots reservedSlots grantedSlots active').lean();
  const sharedTotals = sharedItems.reduce((totals, item) => ({ total: totals.total + item.totalSlots, reserved: totals.reserved + item.reservedSlots, granted: totals.granted + item.grantedSlots, available: totals.available + (item.active ? item.totalSlots - item.reservedSlots - item.grantedSlots : 0) }), { total: 0, reserved: 0, granted: 0, available: 0 });

  res.json({
    sharedStats: { cards: sharedParents.length, publishedCards: sharedParents.filter(entry => entry.status === 'published').length, publicCards: publicIndividualCards + sharedParents.filter(entry => entry.status === 'published').length, ...sharedTotals },
    analytics: {
      home: publicPages.find(row => row._id === 'home')?.count || 0,
      gallery: publicPages.find(row => row._id === 'gallery')?.count || 0,
      wishOpens: wishViews.reduce((sum, row) => sum + row.count, 0),
      sharedOpens: sharedViews[0]?.count || 0,
      wishes: wishViews
    },
    stats: {
      total,
      available,
      reserved,
      granted,
      paused,
      completionRate: total ? Math.round((granted / total) * 1000) / 10 : 0
    },
    recent,
    foundations: foundations.map((row) => ({
      name: row._id || 'Unspecified',
      total: row.total,
      available: row.available,
      reserved: row.reserved,
      granted: row.granted,
      paused: row.paused
    }))
  });
}

export async function listWishes(req, res) {
  await releaseExpiredReservations({ deferNotifications: true });
  const { status, q, campaignId, foundation } = req.query;
  const filter = {};
  if (campaignId) filter.campaign = campaignId;
  if (foundation && foundation !== 'all') filter.partnerFoundation = foundation;
  if (status && status !== 'all') filter.status = status;
  if (q) {
    filter.$or = [
      { nickname: { $regex: q, $options: 'i' } },
      { partnerFoundation: { $regex: q, $options: 'i' } },
      { ornamentCode: { $regex: q, $options: 'i' } },
      { 'donor.fullName': { $regex: q, $options: 'i' } },
      { 'donor.universityEmail': { $regex: q, $options: 'i' } }
    ];
  }
  const [wishes, foundations] = await Promise.all([
    Wish.find(filter)
      .select('nickname wishItems status reservationExpiresAt ornamentCode partnerFoundation donor.fullName')
      .sort({ createdAt: -1 })
      .lean(),
    Wish.distinct('partnerFoundation', campaignFilter(campaignId))
  ]);
  res.json({ wishes, foundations: foundations.filter(Boolean).sort((a, b) => a.localeCompare(b)) });
}

export async function getWish(req, res) {
  const wish = await Wish.findById(req.params.id)
    .populate('grantedByOfficer', 'name email')
    .populate('campaign', 'name academicPeriod startDate deadline status');
  if (!wish) return res.status(404).json({ message: 'Wish not found.' });
  res.json({ wish });
}

export async function createWish(req, res) {
  let childProfile;
  try { childProfile = cleanChildProfile(req.body.childProfile); }
  catch (error) { return res.status(400).json({ message: error.message }); }
  const { campaignId, nickname, partnerFoundation, notes, ageGroup, gender } = req.body;
  if (!campaignId) return res.status(400).json({ message: 'Please choose a campaign.' });
  if (!nickname || !partnerFoundation) {
    return res.status(400).json({ message: 'Nickname and partner foundation are required.' });
  }

  const campaign = await Campaign.findById(campaignId);
  if (!campaign) return res.status(404).json({ message: 'Campaign not found.' });
  if (['completed', 'archived'].includes(campaign.status)) {
    return res.status(409).json({ message: 'New wishes cannot be added to a completed or archived campaign.' });
  }

  let code;
  do { code = createOrnamentCode(); } while (await Wish.exists({ ornamentCode: code }));
  const wish = await Wish.create({
    campaign: campaign._id,
    childProfile,
    nickname: nickname.trim(),
    partnerFoundation: partnerFoundation.trim(),
    wishItems: [],
    notes: notes?.trim() || '',
    ageGroup: ageGroup?.trim() || '',
    gender: gender?.trim() || '',
    ornamentCode: code,
    isPublished: true,
    history: [{
      action: 'wish_created',
      toStatus: 'available',
      note: `Wish added to ${campaign.name}.`,
      actorName: req.user.name,
      actorType: 'officer'
    }]
  });
  await wish.populate('campaign', 'name academicPeriod startDate deadline status');
  res.status(201).json({ wish });
}

export async function updateWish(req, res) {
  let childProfile;
  if (req.body.childProfile !== undefined) {
    try { childProfile = cleanChildProfile(req.body.childProfile); }
    catch (error) { return res.status(400).json({ message: error.message }); }
  }
  const wish = await Wish.findById(req.params.id);
  if (!wish) return res.status(404).json({ message: 'Wish not found.' });
  for (const key of ['nickname', 'partnerFoundation']) {
    if (req.body[key] !== undefined && (typeof req.body[key] !== 'string' || !req.body[key].trim())) {
      return res.status(400).json({ message: 'Nickname and partner foundation are required.' });
    }
  }
  const allowed = ['nickname', 'partnerFoundation', 'wishItems', 'notes', 'ageGroup', 'gender'];
  if (childProfile) wish.childProfile = childProfile;
  for (const key of allowed) if (req.body[key] !== undefined) wish[key] = req.body[key];

  if (req.body.campaignId !== undefined) {
    const campaign = await Campaign.findById(req.body.campaignId);
    if (!campaign) return res.status(404).json({ message: 'Campaign not found.' });
    if (['completed', 'archived'].includes(campaign.status)) {
      return res.status(409).json({ message: 'A wish cannot be moved into a completed or archived campaign.' });
    }
    wish.campaign = campaign._id;
  }

  wish.history.push({ action: 'wish_updated', note: 'Wish details were updated.', actorName: req.user.name, actorType: 'officer' });
  await wish.save();
  await wish.populate('campaign', 'name academicPeriod startDate deadline status');
  res.json({ wish });
}

export async function changeStatus(req, res) {
  const { status, note } = req.body;
  if (!['available', 'reserved', 'granted', 'paused'].includes(status)) return res.status(400).json({ message: 'Invalid status.' });
  const wish = await Wish.findById(req.params.id).populate('campaign');
  if (!wish) return res.status(404).json({ message: 'Wish not found.' });
  if (status === 'reserved' && !wish.donor) return res.status(400).json({ message: 'A wish cannot be marked reserved without donor information.' });
  if (status === 'available' && wish.campaign && ['completed', 'archived'].includes(wish.campaign.status)) {
    return res.status(409).json({ message: 'A completed or archived campaign cannot reopen wishes.' });
  }

  const from = wish.status;
  const releasedReservation = from === 'reserved' && status === 'available' && wish.donor
    ? { nickname: wish.nickname, wishItems: [...wish.wishItems], donor: { email: wish.donor.email } }
    : null;
  wish.status = status;
  if (status === 'available') {
    wish.donor = undefined;
    wish.reservationExpiresAt = null;
    wish.reminderSentForDeadline = null;
    wish.grantedAt = null;
    wish.grantedByOfficer = null;
  }
  if (status === 'granted') {
    wish.grantedAt = new Date();
    wish.grantedByOfficer = req.user._id;
    wish.reservationExpiresAt = null;
  }
  wish.history.push({ action: 'status_changed', fromStatus: from, toStatus: status, note: note || '', actorName: req.user.name, actorType: 'officer' });
  await wish.save();
  let releaseEmail;
  if (releasedReservation) {
    if (!releasedReservation.donor.email) {
      releaseEmail = { status: 'missing_email' };
    } else {
      try {
        const result = await sendDonorLifecycleEmail(releasedReservation, 'manuallyReleased');
        releaseEmail = { status: result?.mocked ? 'not_configured' : 'accepted' };
      } catch (error) {
        console.error('Manual reservation release email failed:', error);
        releaseEmail = { status: 'failed' };
      }
    }
  }
  if (status === 'granted' && from !== 'granted') {
    sendDonorLifecycleEmail(wish, 'received').catch((error) => console.error('Gift receipt email failed:', error));
  }
  res.json({ wish, ...(releaseEmail ? { releaseEmail } : {}) });
}

export async function extendDeadline(req, res) {
  const wish = await Wish.findById(req.params.id).populate('campaign');
  if (!wish) return res.status(404).json({ message: 'Wish not found.' });
  if (wish.status !== 'reserved' || !wish.donor) return res.status(400).json({ message: 'Only reserved wishes can have a donor deadline.' });
  const next = new Date(req.body.reservationExpiresAt);
  if (Number.isNaN(next.getTime()) || next <= new Date()) return res.status(400).json({ message: 'Choose a future deadline.' });
  if (wish.campaign?.deadline && next > new Date(wish.campaign.deadline)) {
    return res.status(400).json({ message: 'Deadline cannot be after the campaign deadline.' });
  }
  wish.reservationExpiresAt = next;
  wish.donor.promisedDropOffAt = next;
  wish.history.push({ action: 'deadline_extended', note: req.body.note || `Drop-off deadline moved to ${next.toISOString()}.`, actorName: req.user.name, actorType: 'officer' });
  await wish.save();
  sendDeadlineUpdate(wish).catch((error) => console.error('Deadline update notification error:', error));
  res.json({ wish });
}

export async function qrPng(req, res) {
  const wish = await Wish.findById(req.params.id);
  if (!wish) return res.status(404).json({ message: 'Wish not found.' });
  const url = `${process.env.PUBLIC_APP_URL || process.env.CLIENT_URL}/wish/${wish.ornamentCode}`;
  const png = await QRCode.toBuffer(url, { width: 600, margin: 2, errorCorrectionLevel: 'M' });
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Content-Disposition', `inline; filename="${wish.nickname}-${wish.ornamentCode}-qr.png"`);
  res.send(png);
}

export async function deleteWish(req, res) {
  const wish = await Wish.findById(req.params.id);
  if (!wish) return res.status(404).json({ message: 'Wish not found.' });
  if (wish.status === 'reserved') return res.status(409).json({ message: 'Release or grant the reservation before deleting this wish.' });
  await wish.deleteOne();
  res.json({ message: 'Wish deleted.' });
}

export async function listOfficers(req, res) {
  const users = await User.find().sort({ createdAt: -1 });
  res.json({ users });
}

export async function createOfficer(req, res) {
  const { name, email, password, role = 'officer' } = req.body;
  if (!name || !email || !password) return res.status(400).json({ message: 'Name, email, and password are required.' });
  const user = await User.create({ name, email, password, role: role === 'admin' ? 'admin' : 'officer' });
  res.status(201).json({ user: { id: user._id, name: user.name, email: user.email, role: user.role } });
}
