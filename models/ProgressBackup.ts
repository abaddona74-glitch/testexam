import mongoose from 'mongoose';

const ProgressBackupSchema = new mongoose.Schema({
  phone: {
    type: String,
    default: undefined,
  },
  email: {
    type: String,
    default: undefined,
  },
  progress: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
  },
  userName: {
    type: String,
    default: '',
  },
  userId: {
    type: String,
    default: '',
  },
  contactType: {
    type: String,
    enum: ['phone', 'email'],
    default: 'phone',
  },
  verifiedAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

ProgressBackupSchema.index({ phone: 1 }, { unique: true, sparse: true });
ProgressBackupSchema.index({ email: 1 }, { unique: true, sparse: true });

// Mongoose 9 passes no `next` to pre hooks (calling it threw on every save()).
ProgressBackupSchema.pre('save', function () {
  this.updatedAt = new Date();
});

export type ProgressBackupDoc = mongoose.InferSchemaType<typeof ProgressBackupSchema>;

const ProgressBackup = (mongoose.models.ProgressBackup as mongoose.Model<ProgressBackupDoc>) || mongoose.model<ProgressBackupDoc>('ProgressBackup', ProgressBackupSchema);

export default ProgressBackup;
