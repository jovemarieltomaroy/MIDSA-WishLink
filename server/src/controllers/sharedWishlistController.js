import crypto from 'crypto';
import mongoose from 'mongoose';
import SharedWishlist from '../models/SharedWishlist.js';
import SharedWishlistItem from '../models/SharedWishlistItem.js';
import SharedReservation from '../models/SharedReservation.js';
import SharedVerification from '../models/SharedVerification.js';
import SharedPageView from '../models/SharedPageView.js';
import Campaign from '../models/Campaign.js';
import { createOrnamentCode } from '../utils/codes.js';
import { getDefaultExpiry, formatPHDate } from '../utils/dates.js';
import { getPublicOrganizationSettings } from '../services/organizationSettingsService.js';
import { sendEmail, sendEmailVerificationCode, sendReservationConfirmation } from '../services/notificationService.js';

const fail = (status, message) => Object.assign(new Error(message), { status });
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const hash = value => crypto.createHmac('sha256', process.env.JWT_SECRET).update(String(value)).digest('hex');
const accessHash = value => crypto.createHash('sha256').update(value).digest('hex');
const imageValid = value => !value || (typeof value === 'string' && value.length <= 850000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value));
const validId = value => mongoose.isValidObjectId(value);
const publicItem = item => ({ _id: item._id, name: item.name, description: item.description, image: item.image, quantity: item.quantity, unit: item.unit, specifications: item.specifications, instructions: item.instructions, totalSlots: item.totalSlots, reservedSlots: item.reservedSlots, grantedSlots: item.grantedSlots, availableSlots: Math.max(0, item.totalSlots - item.reservedSlots - item.grantedSlots), configured: item.quantity > 0 && Boolean(item.unit) && item.totalSlots > 0 });
const allowed = campaign => campaign && campaign.status === 'active' && new Date(campaign.startDate) <= new Date() && new Date(campaign.deadline) >= new Date();
function validateDonor(data, campaign) {
  const donor = { fullName: String(data.fullName || '').trim(), email: String(data.email || '').trim().toLowerCase(), phoneNumber: String(data.phoneNumber || '').replace(/\D/g, ''), program: String(data.program || '').trim(), yearLevel: String(data.yearLevel || '').trim(), giftNamePreference: data.giftNamePreference === 'name' ? 'name' : 'anonymous', scheduledDropOffAt: new Date(data.scheduledDropOffAt) };
  if (!donor.fullName || !donor.program || !donor.yearLevel || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(donor.email) || !/^(09\d{9}|639\d{9})$/.test(donor.phoneNumber) || [donor.fullName, donor.email, donor.program, donor.yearLevel].some(v => v.length > 200)) throw fail(400, 'Please provide valid donor information.');
  const date = donor.scheduledDropOffAt; const ph = new Date(date.getTime() + 8 * 3600000); const minutes = ph.getUTCHours() * 60 + ph.getUTCMinutes();
  if (Number.isNaN(date.getTime()) || date <= new Date() || date > getDefaultExpiry(campaign.deadline) || date.getTime() % 1800000 || minutes < 480 || minutes > 1020 || [0, 6].includes(ph.getUTCDay())) throw fail(400, 'Choose a future weekday drop-off in 30-minute intervals between 8 AM and 5 PM, before the deadline.');
  return donor;
}
function selectionValid(selection) {
  if (!Array.isArray(selection) || !selection.length || selection.length > 50 || selection.reduce((sum, line) => sum + (Number.isInteger(line?.slots) ? line.slots : 0), 0) > 100) return false;
  const ids = new Set();
  return selection.every(line => validId(line.item) && Number.isInteger(line.slots) && line.slots > 0 && line.slots <= 100 && !ids.has(String(line.item)) && ids.add(String(line.item)));
}
async function sendSharedEmail(reservation, wishlist, subject, introduction, token = '') {
  const org = await getPublicOrganizationSettings();
  const lines = reservation.lines.map(line => `<li>${escape(line.name)}: ${line.slots} gift slot(s), ${escape(line.quantity)} ${escape(line.unit)} per gift${line.specifications ? `; ${escape(line.specifications)}` : ''}${line.instructions ? `; ${escape(line.instructions)}` : ''} (${escape(line.status)})</li>`).join('');
  const root = (process.env.PUBLIC_APP_URL || process.env.CLIENT_URL || '').replace(/\/$/, '');
  const link = token && root ? `<p><a href="${escape(root)}/#reservation=${escape(token)}">View your private reservation</a></p>` : '';
  return sendEmail({ to: reservation.donor.email, subject, html: `<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;line-height:1.7;color:#23332b"><h2>${escape(subject)}</h2><p>${escape(introduction)} ${escape(wishlist.name)}.</p><ul>${lines}</ul><p>Drop-off deadline: ${escape(formatPHDate(reservation.expiresAt))}<br>Drop-off location: ${escape(org.dropOffLocation)}</p>${link}<p>For questions, contact ${escape(org.contactName)} at ${escape(org.contactEmail)}.</p><p>Thank you for helping make a wish come true!</p></div>` });
}

export async function listShared(req, res) {
  const query = req.query.campaignId ? { campaign: req.query.campaignId } : {};
  const wishlists = await SharedWishlist.find(query).select('-coverImage -photos -beneficiaries.image').sort({ createdAt: -1 }).lean();
  res.json({ wishlists });
}
export async function createShared(req, res) {
  const campaign = await Campaign.findById(req.body.campaignId);
  if (!campaign || ['completed', 'archived'].includes(campaign.status)) throw fail(400, 'Choose an editable campaign.');
  const name = String(req.body.name || '').trim(); if (!name || name.length > 200) throw fail(400, 'Enter an organization name.');
  const wishlist = await SharedWishlist.create({ campaign: campaign._id, code: createOrnamentCode(), name });
  res.status(201).json({ wishlist });
}
export async function getSharedAdmin(req, res) {
  const wishlist = await SharedWishlist.findById(req.params.id); if (!wishlist) throw fail(404, 'Shared wishlist not found.');
  const [items, reservations] = await Promise.all([SharedWishlistItem.find({ wishlist: wishlist._id }).sort({ createdAt: 1 }), SharedReservation.find({ wishlist: wishlist._id }).sort({ createdAt: -1 })]);
  res.json({ wishlist, items, reservations });
}
export async function updateShared(req, res) {
  const wishlist = await SharedWishlist.findById(req.params.id); if (!wishlist) throw fail(404, 'Shared wishlist not found.');
  const body = req.body;
  if (body.name !== undefined) { if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 200) throw fail(400, 'Enter an organization name.'); wishlist.name = body.name.trim(); }
  if (body.description !== undefined) { if (typeof body.description !== 'string' || body.description.length > 4000) throw fail(400, 'Description is too long.'); wishlist.description = body.description; }
  if (body.coverImage !== undefined) { if (!imageValid(body.coverImage)) throw fail(400, 'Choose a JPEG, PNG, or WebP image under 600 KB.'); wishlist.coverImage = body.coverImage; }
  if (body.photos !== undefined) { if (!Array.isArray(body.photos) || body.photos.length > 8 || !body.photos.every(imageValid)) throw fail(400, 'Invalid photos.'); wishlist.photos = body.photos; }
  if (body.beneficiaries !== undefined) { if (!Array.isArray(body.beneficiaries) || body.beneficiaries.length > 200 || body.beneficiaries.some(b => typeof b.name !== 'string' || typeof b.category !== 'string' || !b.name.trim() || !b.category.trim() || b.name.length > 120 || b.category.length > 120)) throw fail(400, 'Invalid beneficiary information.'); const ids = body.beneficiaries.filter(b => b._id).map(b => String(b._id)); if (new Set(ids).size !== ids.length || ids.some(id => !wishlist.beneficiaries.id(id))) throw fail(400, 'Invalid beneficiary identifier.'); if (wishlist.beneficiaries.some(b => b.image && !ids.includes(String(b._id)))) throw fail(409, 'Remove the photo before removing or renaming that beneficiary.'); wishlist.beneficiaries = body.beneficiaries.map(b => ({ ...(b._id ? { _id: b._id } : {}), name: b.name.trim(), category: b.category.trim(), image: b._id ? wishlist.beneficiaries.id(b._id)?.image || '' : '' })); }
  if (body.status !== undefined) { if (!['draft', 'published', 'archived'].includes(body.status)) throw fail(400, 'Invalid status.'); wishlist.status = body.status; }
  await wishlist.save(); res.json({ wishlist });
}
export async function updateSharedPhoto(req, res) {
  const { target, image, beneficiaryId, index } = req.body;
  if (!['cover', 'additional', 'beneficiary'].includes(target) || !imageValid(image)) throw fail(400, 'Invalid photo.');
  let filter = { _id: req.params.id }; let update;
  if (target === 'cover') update = { $set: { coverImage: image || '' } };
  if (target === 'additional') {
    if (image) { filter['photos.7'] = { $exists: false }; update = { $push: { photos: image } }; }
    else { if (!Number.isInteger(index) || index < 0 || index > 7) throw fail(400, 'Invalid photo index.'); const wishlist = await SharedWishlist.findById(req.params.id).select('photos'); if (!wishlist || index >= wishlist.photos.length) throw fail(404, 'Photo not found.'); wishlist.photos.splice(index, 1); await wishlist.save(); return res.json({ message: 'Photo removed.' }); }
  }
  if (target === 'beneficiary') { if (!validId(beneficiaryId)) throw fail(400, 'Invalid beneficiary.'); filter['beneficiaries._id'] = beneficiaryId; update = { $set: { 'beneficiaries.$.image': image || '' } }; }
  const result = await SharedWishlist.updateOne(filter, update, { runValidators: true });
  if (!result.matchedCount) throw fail(404, 'Wishlist, beneficiary or photo space not found.');
  res.json({ message: 'Photo updated.' });
}
export async function saveItem(req, res) {
  const wishlist = await SharedWishlist.findById(req.params.id); if (!wishlist) throw fail(404, 'Shared wishlist not found.');
  const b = req.body; const name = String(b.name || '').trim(); const totalSlots = Number(b.totalSlots || 0); const quantity = b.quantity === '' || b.quantity == null ? null : Number(b.quantity);
  if (!name || name.length > 200 || !Number.isInteger(totalSlots) || totalSlots < 0 || totalSlots > 10000 || (quantity !== null && (!Number.isFinite(quantity) || quantity <= 0)) || !imageValid(b.image)) throw fail(400, 'Enter a valid item, quantity and slot count.');
  for (const field of ['description', 'unit', 'specifications', 'instructions']) if (typeof (b[field] || '') !== 'string' || (b[field] || '').length > (field === 'unit' ? 100 : 2000)) throw fail(400, 'Invalid item details.');
  if (totalSlots && (!quantity || !String(b.unit || '').trim())) throw fail(400, 'Configure quantity and unit before adding gift slots.');
  const fields = { name, description: b.description || '', image: b.image || '', quantity, unit: (b.unit || '').trim(), specifications: b.specifications || '', instructions: b.instructions || '', totalSlots, active: b.active !== false };
  if (!req.params.itemId) return res.status(201).json({ item: await SharedWishlistItem.create({ wishlist: wishlist._id, ...fields }) });
  const item = await SharedWishlistItem.findOneAndUpdate({ _id: req.params.itemId, wishlist: wishlist._id, $expr: { $lte: [{ $add: ['$reservedSlots', '$grantedSlots'] }, totalSlots] } }, { $set: fields }, { new: true, runValidators: true });
  if (!item) throw fail(409, 'Item not found or requested slots are below reserved and granted slots.');
  res.json({ item });
}
export async function getPublicShared(req, res) {
  const wishlist = await SharedWishlist.findOne({ code: req.params.code, status: 'published' }).populate('campaign');
  if (!wishlist) throw fail(404, 'This shared wishlist is unavailable.');
  const items = await SharedWishlistItem.find({ wishlist: wishlist._id, active: true }).sort({ createdAt: 1 });
  res.json({ wishlist: { code: wishlist.code, name: wishlist.name, description: wishlist.description, coverImage: wishlist.coverImage, photos: wishlist.photos, beneficiaries: wishlist.beneficiaries, reservationsAllowed: allowed(wishlist.campaign) }, items: items.map(publicItem) });
}
export async function requestSharedVerification(req, res) {
  const wishlist = await SharedWishlist.findOne({ code: req.params.code, status: 'published' }).populate('campaign');
  if (!wishlist || !allowed(wishlist.campaign)) throw fail(409, 'This wishlist is not accepting reservations.');
  const donor = validateDonor(req.body, wishlist.campaign); const selection = req.body.selection;
  if (!selectionValid(selection)) throw fail(400, 'Select at least one available gift slot.');
  const items = await SharedWishlistItem.find({ _id: { $in: selection.map(x => x.item) }, wishlist: wishlist._id, active: true });
  if (items.length !== selection.length || selection.some(line => { const item = items.find(x => String(x._id) === String(line.item)); return !item || !item.quantity || !item.unit || item.totalSlots - item.reservedSlots - item.grantedSlots < line.slots; })) throw fail(409, 'Availability changed. Please review your selection.');
  const code = crypto.randomInt(100000, 1000000).toString();
  const verification = await SharedVerification.create({ wishlist: wishlist._id, email: donor.email, codeHash: hash(code), donor, selection, expiresAt: new Date(Date.now() + 600000) });
  try { await sendEmailVerificationCode({ email: donor.email, code, nickname: escape(wishlist.name) }); } catch (error) { await verification.deleteOne(); throw fail(502, 'Could not send the verification email.'); }
  res.json({ verificationId: verification._id, email: donor.email });
}
export async function recordSharedPageView(req, res) {
  const wishlist = await SharedWishlist.findOne({ code: req.params.code, status: 'published' }).select('_id campaign');
  if (!wishlist) return res.sendStatus(404);
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  await SharedPageView.updateOne({ day, wishlist: wishlist._id }, { $inc: { count: 1 }, $setOnInsert: { campaign: wishlist.campaign } }, { upsert: true });
  return res.sendStatus(204);
}
export async function verifyShared(req, res) {
  if (!validId(req.body.verificationId)) throw fail(400, 'Invalid verification request.');
  const verification = await SharedVerification.findById(req.body.verificationId);
  if (!verification || verification.expiresAt <= new Date() || verification.attempts >= 5) throw fail(400, 'Verification expired or is no longer available.');
  const supplied = hash(String(req.body.code || '').trim());
  if (!crypto.timingSafeEqual(Buffer.from(supplied, 'hex'), Buffer.from(verification.codeHash, 'hex'))) { await SharedVerification.updateOne({ _id: verification._id }, { $inc: { attempts: 1 } }); throw fail(400, 'Incorrect verification code.'); }
  const token = crypto.randomBytes(32).toString('hex'); let created; let wishlist;
  const session = await mongoose.startSession();
  try { await session.withTransaction(async () => {
    const currentVerification = await SharedVerification.findOneAndDelete({ _id: verification._id, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 } }, { session });
    if (!currentVerification) throw fail(409, 'Verification has already been used or expired.');
    wishlist = await SharedWishlist.findOne({ _id: currentVerification.wishlist, code: req.params.code, status: 'published' }).populate('campaign').session(session);
    if (!wishlist || !allowed(wishlist.campaign)) throw fail(409, 'This wishlist is not accepting reservations.');
    const donor = validateDonor(currentVerification.donor, wishlist.campaign); const lines = [];
    for (const selected of currentVerification.selection) {
      const item = await SharedWishlistItem.findOneAndUpdate({ _id: selected.item, wishlist: wishlist._id, active: true, quantity: { $gt: 0 }, unit: { $ne: '' }, $expr: { $gte: [{ $subtract: ['$totalSlots', { $add: ['$reservedSlots', '$grantedSlots'] }] }, selected.slots] } }, { $inc: { reservedSlots: selected.slots } }, { new: true, session });
      if (!item) throw fail(409, 'Availability changed. Please review your selection.');
      for (let n = 0; n < selected.slots; n++) lines.push({ item: item._id, name: item.name, quantity: item.quantity, unit: item.unit, specifications: item.specifications, instructions: item.instructions, slots: 1 });
    }
    [created] = await SharedReservation.create([{ wishlist: wishlist._id, campaign: wishlist.campaign._id, donor, lines, expiresAt: getDefaultExpiry(wishlist.campaign.deadline), accessHash: accessHash(token), verificationId: verification._id, history: [{ action: 'reserved', at: new Date() }] }], { session });
  }); } finally { await session.endSession(); }
  const wishItems = created.lines.map(line => `${line.name}: ${line.quantity} ${line.unit}${line.specifications ? `; ${line.specifications}` : ''}${line.instructions ? `; ${line.instructions}` : ''}`);
  sendReservationConfirmation({ nickname: wishlist.name, ornamentCode: wishlist.code, wishItems, donor: created.donor, reservationExpiresAt: created.expiresAt }, token).catch(error => console.error('Shared confirmation notification failed:', error));
  res.status(201).json({ message: 'Your reservation is confirmed.', token });
}
export async function viewSharedReservation(token) {
  const reservation = await SharedReservation.findOne({ accessHash: accessHash(token) }).populate('wishlist', 'name');
  if (!reservation) return null;
  const status = reservation.lines.every(x => x.status === 'granted') ? 'granted' : reservation.lines.some(x => x.status === 'reserved') ? 'reserved' : 'closed';
  return { shared: true, nickname: reservation.wishlist?.name || 'Shared wishlist', status, lines: reservation.lines.map(x => ({ name: x.name, slots: x.slots, quantity: x.quantity, unit: x.unit, specifications: x.specifications, instructions: x.instructions, status: x.status })), scheduledDropOffAt: reservation.donor.scheduledDropOffAt, reservationExpiresAt: reservation.expiresAt, organization: await getPublicOrganizationSettings() };
}
export async function changeSharedLine(req, res) {
  const { action } = req.body; if (!['grant', 'release'].includes(action)) throw fail(400, 'Invalid action.');
  let updated; let wishlist; const session = await mongoose.startSession();
  try { await session.withTransaction(async () => {
    const reservation = await SharedReservation.findById(req.params.reservationId).session(session);
    if (!reservation || String(reservation.wishlist) !== req.params.id) throw fail(404, 'Reservation not found.');
    const line = reservation.lines.id(req.params.lineId); if (!line || line.status !== 'reserved' || reservation.expiresAt <= new Date()) throw fail(409, 'This commitment is no longer active.');
    const delta = { reservedSlots: -line.slots }; if (action === 'grant') delta.grantedSlots = line.slots;
    const item = await SharedWishlistItem.findOneAndUpdate({ _id: line.item, reservedSlots: { $gte: line.slots } }, { $inc: delta }, { session, new: true });
    if (!item) throw fail(409, 'Gift slot counts could not be updated.');
    line.status = action === 'grant' ? 'granted' : 'released'; if (action === 'grant') { line.grantedAt = new Date(); line.grantedBy = req.user._id; }
    reservation.history.push({ action, line: line._id, actor: req.user._id, at: new Date() }); await reservation.save({ session }); updated = reservation;
    wishlist = await SharedWishlist.findById(req.params.id).session(session);
  }); } finally { await session.endSession(); }
  sendSharedEmail(updated, wishlist, action === 'grant' ? 'MIDSA WishLink: Gift drop-off confirmed' : 'MIDSA WishLink: Reservation update', action === 'grant' ? 'We confirmed receipt of a gift for' : 'A reservation was released for').catch(error => console.error('Shared lifecycle email failed:', error));
  res.json({ reservation: updated });
}
export async function extendSharedDeadline(req, res) {
  const wishlist = await SharedWishlist.findById(req.params.id).populate('campaign');
  if (!wishlist) throw fail(404, 'Shared wishlist not found.');
  const next = new Date(req.body.expiresAt);
  if (Number.isNaN(next.getTime()) || next <= new Date() || next > new Date(wishlist.campaign.deadline)) throw fail(400, 'Choose a future deadline before the campaign deadline.');
  const reservation = await SharedReservation.findOneAndUpdate({ _id: req.params.reservationId, wishlist: wishlist._id, expiresAt: { $gt: new Date() }, 'lines.status': 'reserved' }, { $set: { expiresAt: next, reminderSentForDeadline: null }, $push: { history: { action: 'deadline_extended', actor: req.user._id, at: new Date(), deadline: next } } }, { new: true });
  if (!reservation) throw fail(409, 'Only an active reservation can be extended.');
  sendSharedEmail(reservation, wishlist, 'MIDSA WishLink: Drop-off deadline updated', 'The drop-off deadline was updated for').catch(error => console.error('Shared deadline email failed:', error));
  res.json({ reservation });
}
