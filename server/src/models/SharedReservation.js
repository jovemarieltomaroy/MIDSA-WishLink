import mongoose from 'mongoose';

const lineSchema = new mongoose.Schema({
  item: { type: mongoose.Schema.Types.ObjectId, ref: 'SharedWishlistItem', required: true },
  name: String,
  quantity: Number,
  unit: String,
  specifications: String,
  instructions: String,
  slots: { type: Number, required: true, min: 1 },
  status: { type: String, enum: ['reserved', 'granted', 'released', 'expired'], default: 'reserved' },
  grantedAt: Date,
  grantedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
});

const reservationSchema = new mongoose.Schema({
  wishlist: { type: mongoose.Schema.Types.ObjectId, ref: 'SharedWishlist', required: true, index: true },
  campaign: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', required: true, index: true },
  donor: { type: mongoose.Schema.Types.Mixed, required: true },
  lines: { type: [lineSchema], required: true },
  expiresAt: { type: Date, required: true, index: true },
  accessHash: { type: String, required: true, select: false, unique: true },
  verificationId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  reminderSentForDeadline: Date,
  history: { type: [mongoose.Schema.Types.Mixed], default: [] }
}, { timestamps: true });

export default mongoose.model('SharedReservation', reservationSchema);
