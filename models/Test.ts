import mongoose from 'mongoose';

const TestSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
  },
  folder: {
    type: String,
    required: false,
    default: 'General'
  },
  content: {
    type: Object, // Changed from Array to Object to support { test_questions: [...] } structure
    required: true,
  },
  isPrivate: {
    type: Boolean,
    default: false,
  },
  password: {
    type: String,
    required: false,
  },
  uploaderId: {
    type: String,
    required: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  }
});

export type TestDoc = mongoose.InferSchemaType<typeof TestSchema>;

const Test = (mongoose.models.Test as mongoose.Model<TestDoc>) || mongoose.model<TestDoc>('Test', TestSchema);

export default Test;
