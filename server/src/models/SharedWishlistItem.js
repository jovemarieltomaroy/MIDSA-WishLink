import mongoose from 'mongoose';

const itemSchema = new mongoose.Schema({
  wishlist: { type: mongoose.Schema.Types.ObjectId, ref: 'SharedWishlist', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, default: '', maxlength: 2000 },
  image: { type: String, default: '' },
  quantity: { type: Number, default: null, min: 0 },
  unit: { type: String, default: '', maxlength: 100 },
  specifications: { type: String, default: '', maxlength: 2000 },
  instructions: { type: String, default: '', maxlength: 2000 },
  totalSlots: { type: Number, default: 0, min: 0 },
  reservedSlots: { type: Number, default: 0, min: 0 },
  grantedSlots: { type: Number, default: 0, min: 0 },
  active: { type: Boolean, default: true }
}, { timestamps: true });

export default mongoose.model('SharedWishlistItem', itemSchema);
