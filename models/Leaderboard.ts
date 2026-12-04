import mongoose from 'mongoose';

const LeaderboardSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
  },
  testId: {
    type: String,
    required: false,
  },
  category: {
    type: String,
    required: false,
  },
  testName: {
    type: String,
    required: true,
  },
  score: {
    type: Number,
    required: true,
  },
  total: {
    type: Number,
    required: true,
  },
  difficulty: {
    type: String,
    required: false, // Make it optional for backward compatibility
  },
  duration: {
    type: Number, // milliseconds
    required: false,
  },
  date: {
    type: Date,
    default: Date.now,
  },
  questions: {
    type: Array, // Stores the full question objects for review
    required: false,
  },
  answers: {
    type: Object, // Stores the user's answers {index: optionId}
    required: false,
  },
  country: {
    type: String,
    required: false,
  },
  city: {
    type: String,
    required: false,
  },
  region: {
    type: String,
    required: false,
  }
});

export type LeaderboardDoc = mongoose.InferSchemaType<typeof LeaderboardSchema>;

const Leaderboard = (mongoose.models.Leaderboard as mongoose.Model<LeaderboardDoc>) || mongoose.model<LeaderboardDoc>('Leaderboard', LeaderboardSchema);

export default Leaderboard;
