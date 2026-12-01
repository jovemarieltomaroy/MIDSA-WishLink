import mongoose from 'mongoose';

const pageViewSchema = new mongoose.Schema({
  day: { type: String, required: true },
  page: { type: String, enum: ['home', 'gallery', 'wish'], required: true },
  wish: { type: mongoose.Schema.Types.ObjectId, ref: 'Wish', default: null },
  campaign: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', default: null },
  count: { type: Number, default: 0 }
}, { versionKey: false });
pageViewSchema.index({ day: 1, page: 1, wish: 1 }, { unique: true });
export default mongoose.model('PageView', pageViewSchema);
