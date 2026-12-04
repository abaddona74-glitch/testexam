import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema({
  userName: {
    type: String,
    required: true,
    unique: true,
    trim: true,
  },
  email: {
    type: String,
    default: '',
    index: true,
  },
  stars: {
    type: Number,
    default: 100,
    min: 0,
  },
  lastSpinDate: {
    type: String,
    default: null,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

// Mongoose 9 passes no `next` to pre hooks (calling it threw on every save()).
UserSchema.pre('save', function () {
  this.updatedAt = new Date();
});

export type UserDoc = mongoose.InferSchemaType<typeof UserSchema>;

const User = (mongoose.models.User as mongoose.Model<UserDoc>) || mongoose.model<UserDoc>('User', UserSchema);

export default User;
