import mongoose, { model, models, Schema } from "mongoose";

/** One row per day from Google Search Console (sc-domain:upscprepnotes.in), written by scripts/gsc-daily.mjs. */
const gscDailySchema = new Schema(
  {
    date: { type: String, required: true, unique: true },
    clicks: { type: Number, default: 0 },
    impressions: { type: Number, default: 0 },
    ctr: { type: Number, default: 0 },
    position: { type: Number, default: 0 },
    fetchedAt: { type: Date, default: Date.now },
  },
  { collection: "gscdaily" },
);

export const GscDailyModel = (models.GscDaily as mongoose.Model<unknown>) || model("GscDaily", gscDailySchema);
