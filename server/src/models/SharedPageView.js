import mongoose from 'mongoose';
const schema = new mongoose.Schema({ day: { type: String, required: true }, wishlist: { type: mongoose.Schema.Types.ObjectId, ref: 'SharedWishlist', required: true }, campaign: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', required: true }, count: { type: Number, default: 0 } }, { versionKey: false });
schema.index({ day: 1, wishlist: 1 }, { unique: true });
export default mongoose.model('SharedPageView', schema);
