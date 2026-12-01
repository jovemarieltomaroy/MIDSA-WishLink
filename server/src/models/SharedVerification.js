import mongoose from 'mongoose';

const sharedVerificationSchema = new mongoose.Schema({
  wishlist: { type: mongoose.Schema.Types.ObjectId, ref: 'SharedWishlist', required: true },
  email: { type: String, required: true },
  codeHash: { type: String, required: true },
  donor: { type: mongoose.Schema.Types.Mixed, required: true },
  selection: { type: [mongoose.Schema.Types.Mixed], required: true },
  expiresAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 }
}, { timestamps: true });
sharedVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export default mongoose.model('SharedVerification', sharedVerificationSchema);
