import mongoose from 'mongoose';

const promoCodeSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, lowercase: true, trim: true },
  action: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

export type PromoCodeDoc = mongoose.InferSchemaType<typeof promoCodeSchema>;

const PromoCode = (mongoose.models.PromoCode as mongoose.Model<PromoCodeDoc>) || mongoose.model<PromoCodeDoc>('PromoCode', promoCodeSchema);

export default PromoCode;
