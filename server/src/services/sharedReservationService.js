import mongoose from 'mongoose';
import SharedReservation from '../models/SharedReservation.js';
import SharedWishlistItem from '../models/SharedWishlistItem.js';
import { sendEmail } from './notificationService.js';

export async function releaseExpiredSharedReservations() {
  const now = new Date();
  const expired = await SharedReservation.find({ expiresAt: { $lte: now }, 'lines.status': 'reserved' }).select('_id');
  for (const candidate of expired) {
    const session = await mongoose.startSession();
    let released;
    try {
      await session.withTransaction(async () => {
        const reservation = await SharedReservation.findOne({ _id: candidate._id, expiresAt: { $lte: now }, 'lines.status': 'reserved' }).session(session);
        if (!reservation) return;
        for (const line of reservation.lines.filter(entry => entry.status === 'reserved')) {
          const item = await SharedWishlistItem.findOneAndUpdate({ _id: line.item, reservedSlots: { $gte: line.slots } }, { $inc: { reservedSlots: -line.slots } }, { session });
          if (!item) throw new Error('Shared reservation slot counts are inconsistent.');
          line.status = 'expired';
        }
        reservation.history.push({ action: 'expired', at: now });
        await reservation.save({ session });
        released = reservation;
      });
    } finally { await session.endSession(); }
    if (released) {
      sendEmail({ to: released.donor.email, subject: 'MIDSA WishLink: Reservation update', html: `<p>Your shared wishlist reservation has expired and its unfulfilled gift slots have been released.</p><p>Please contact the MIDSA team if you have questions.</p>` }).catch(error => console.error('Shared expiry email failed:', error));
    }
  }
  return expired.length;
}

export async function sendSharedDeadlineReminders() {
  const now = new Date();
  const candidates = await SharedReservation.find({ expiresAt: { $gt: now, $lte: new Date(now.getTime() + 86400000) }, 'lines.status': 'reserved', $expr: { $ne: [{ $ifNull: ['$reminderSentForDeadline', null] }, '$expiresAt'] } });
  for (const candidate of candidates) {
    const claimed = await SharedReservation.findOneAndUpdate({ _id: candidate._id, expiresAt: candidate.expiresAt, 'lines.status': 'reserved', reminderSentForDeadline: { $ne: candidate.expiresAt } }, { $set: { reminderSentForDeadline: candidate.expiresAt } }, { new: true });
    if (!claimed) continue;
    try {
      await sendEmail({ to: claimed.donor.email, subject: 'MIDSA WishLink: One day left to drop off your gifts', html: '<p>You have one day or less to drop off your reserved shared wishlist gifts. Please contact the MIDSA team if you need more time.</p>' });
    } catch (error) {
      await SharedReservation.updateOne({ _id: claimed._id, expiresAt: claimed.expiresAt, reminderSentForDeadline: claimed.expiresAt }, { $set: { reminderSentForDeadline: null } });
      console.error('Shared reminder email failed:', error);
    }
  }
}
