import { connectDB } from "@/lib/mongodb";
import { GscDailyModel } from "@/models/gsc-daily.model";

export type SearchDay = { date: string; clicks: number; impressions: number; ctr: number; position: number; fetchedAt?: Date };

/** The last `days` days of Search Console totals, newest first. Google's data lags about 3 days. */
export async function searchConsoleDaily(days = 14): Promise<SearchDay[]> {
  await connectDB();
  const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
  return (await GscDailyModel.find({ date: { $gte: since } }).sort({ date: -1 }).lean()) as unknown as SearchDay[];
}
