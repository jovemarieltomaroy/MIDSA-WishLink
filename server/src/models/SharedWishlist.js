import mongoose from 'mongoose';

const beneficiarySchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  category: { type: String, required: true, trim: true, maxlength: 120 },
  image: { type: String, default: '' }
});

const sharedWishlistSchema = new mongoose.Schema({
  campaign: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', required: true, index: true },
  code: { type: String, required: true, immutable: true, unique: true },
  name: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, default: '', maxlength: 4000 },
  coverImage: { type: String, default: '' },
  photos: { type: [String], default: [] },
  beneficiaries: { type: [beneficiarySchema], default: [] },
  status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft', index: true }
}, { timestamps: true });

export default mongoose.model('SharedWishlist', sharedWishlistSchema);
