import mongoose from 'mongoose';

const CommentSchema = new mongoose.Schema({
  testId: {
    type: String,
    required: true,
    index: true,
  },
  userName: {
    type: String,
    required: true,
  },
  text: {
    type: String,
    required: true,
    maxlength: 5000,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Compound index for efficient queries
CommentSchema.index({ testId: 1, createdAt: -1 });

export type CommentDoc = mongoose.InferSchemaType<typeof CommentSchema>;

const Comment = (mongoose.models.Comment as mongoose.Model<CommentDoc>) || mongoose.model<CommentDoc>('Comment', CommentSchema);

export default Comment;
