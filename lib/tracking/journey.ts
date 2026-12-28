import { TrackingEventModel } from "@/models/tracking.model";

const WINDOW_MS = 30 * 24 * 3600 * 1000;
const MAX_EVENTS = 300;

/**
 * The events a buyer produced before paying. Matches on the visitor ID, the session ID or the email,
 * so it still finds the path when the cookie was reset, the session changed or the browser was switched
 * after the email was given. Excludes the purchase itself and anything after payment.
 */
export async function purchaseJourney(o: { visitorId?: string; sessionId?: string; email?: string; paidAt: Date }) {
  const or: Record<string, string>[] = [];
  if (o.visitorId) or.push({ visitorId: o.visitorId });
  if (o.sessionId) or.push({ sessionId: o.sessionId });
  if (o.email) or.push({ email: o.email });
  if (!or.length) return [];
  const rows = await TrackingEventModel.find(
    { $or: or, ts: { $gte: new Date(o.paidAt.getTime() - WINDOW_MS), $lte: o.paidAt }, event: { $ne: "purchase" } },
    { _id: 0, event: 1, ts: 1, path: 1, props: 1, visitorId: 1, sessionId: 1 },
  )
    .sort({ ts: 1 })
    .limit(MAX_EVENTS)
    .lean();
  return rows.map((r) => ({ event: r.event, ts: r.ts, path: r.path, props: r.props, visitorId: r.visitorId, sessionId: r.sessionId }));
}
