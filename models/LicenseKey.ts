import mongoose from 'mongoose';

const LicenseKeySchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    unique: true,
  },
  status: {
    type: String,
    enum: ['active', 'used', 'expired'],
    default: 'active',
  },
  type: {
    type: String,
    enum: ['daily', 'weekly', 'monthly', 'unlimited'],
    default: 'weekly',
  },
  usedBy: {
    type: String, // Store the userId or DeviceId of the whoever used it
    default: null
  },
  generatedFor: {
    type: String, // Store identifier of who generated it (for trial keys)
    default: null
  },
  activatedAt: {
    type: Date,
    default: null
  },
  expiresAt: {
    type: Date,
    default: null
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

export type LicenseKeyDoc = mongoose.InferSchemaType<typeof LicenseKeySchema>;

const LicenseKey = (mongoose.models.LicenseKey as mongoose.Model<LicenseKeyDoc>) || mongoose.model<LicenseKeyDoc>('LicenseKey', LicenseKeySchema);

export default LicenseKey;
