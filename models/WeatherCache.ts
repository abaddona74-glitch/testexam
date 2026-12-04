import mongoose from 'mongoose';

const WeatherCacheSchema = new mongoose.Schema({
  cacheKey: {
    type: String,
    required: true,
    unique: true,
  },
  data: {
    type: mongoose.Schema.Types.Mixed,
    required: true,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

WeatherCacheSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 7200 });

export type WeatherCacheDoc = mongoose.InferSchemaType<typeof WeatherCacheSchema>;

const WeatherCache = (mongoose.models.WeatherCache as mongoose.Model<WeatherCacheDoc>) || mongoose.model<WeatherCacheDoc>('WeatherCache', WeatherCacheSchema);

export default WeatherCache;