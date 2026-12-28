import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { NurtureCampaignModel } from "@/models/nurture-campaign.model";
import { EmailSuppressionModel } from "@/models/email-suppression.model";
import { FreeDownloadLeadModel } from "@/models/free-download-lead.model";
import { FreeMaterialLeadModel } from "@/models/free-material-lead.model";
import { OrderModel } from "@/models/order.model";
import { PDFModel } from "@/models/pdf.model";
import { TopperModel } from "@/models/topper.model";
import { sendEmail } from "@/lib/resend";
import { unsubscribeHeaders } from "@/lib/email-links";
import { EMAIL_RE } from "@/lib/handoff";
import { NURTURE_EMAILS } from "@/lib/nurture-emails";
import { copyReady, materialFollowUp, materialUnavailable } from "@/lib/followup-emails";
import { ALTERNATIVES } from "@/lib/materials-meta";
import { displayName } from "@/lib/topper-stats";
import { checkRateLimit } from "@/lib/rate-limit";
import { logCronRun } from "@/lib/cron-log";

export const maxDuration = 60;

/**
 * Emails per run (one run a day). Resend's free plan allows 100 a day and 3,000 a month, and downloads and
 * orders already use 20 to 40 a day, so this stays well below the limit: an order email must never be refused.
 */
const DAILY = Number(process.env.NURTURE_BATCH) || 60;
const MAX_COPY_READY = 20;
const MAX_MATERIAL = 30;
/** The nurture email that carries the answer copies offer. Most of the old backlog is waiting for this one. */
const OFFER_STEP = 2;
const FRESH_MS = 14 * 86400000;
const HOUR = 3600000;

type Job = { kind: "copy" | "material" | "nurture"; email: string; subject: string; html: string; done: () => Promise<unknown> };

/** "Drishti IAS Notes 2025 — Free Books Hindi & English" reads better in a subject line as "Drishti IAS Notes 2025". */
const shortTitle = (t: string) => t.split(/\s+[—–]\s+/)[0].replace(/\s+Free Download$/i, "").replace(/\s+PDF$/i, "").trim();

/** Addresses Resend could not deliver to go on the do-not-mail list. Repeated bounces push real mail into spam. */
async function suppressBounced(): Promise<number> {
  try {
    const res = await fetch("https://api.resend.com/emails?limit=100", { headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` } });
    if (!res.ok) return 0;
    const { data = [] } = (await res.json()) as { data?: { to: string[]; last_event: string }[] };
    const bad = [...new Set(data.filter((e) => ["bounced", "complained", "suppressed"].includes(e.last_event)).flatMap((e) => e.to.map((t) => t.toLowerCase())))];
    for (const email of bad) await EmailSuppressionModel.updateOne({ email }, { $setOnInsert: { email, reason: "bounced" } }, { upsert: true });
    return bad.length;
  } catch {
    return 0;
  }
}

/** Never mailed: unsubscribed or bouncing addresses, buyers, and addresses that are not valid. */
async function blockedEmails(): Promise<(email: string) => boolean> {
  const [suppressed, buyers] = await Promise.all([
    EmailSuppressionModel.distinct("email") as Promise<string[]>,
    OrderModel.distinct("email", { status: { $in: ["paid", "delivered"] } }) as Promise<string[]>,
  ]);
  const set = new Set([...suppressed, ...buyers].filter(Boolean).map((e) => e.toLowerCase()));
  return (email) => set.has(email) || !EMAIL_RE.test(email) || /[^\x21-\x7e]|\.\.|[,;<>()]/.test(email);
}

/** People who asked for a topper's copy we did not have (or did not finish the form), now that we hold it. */
async function copyReadyJobs(blocked: (e: string) => boolean): Promise<Job[]> {
  const toppers = await TopperModel.find(
    { $or: [{ "freeAnswerCopyUrls.0": { $exists: true } }, { freeAnswerCopyUrl: { $nin: ["", null] } }] },
    { slug: 1, firstName: 1, lastName: 1, freeAnswerCopyUrl: 1, freeAnswerCopyUrls: 1 },
  ).lean<{ slug: string; firstName: string; lastName: string; freeAnswerCopyUrl?: string; freeAnswerCopyUrls?: string[] }[]>();
  const bySlug = new Map(toppers.map((t) => [t.slug, t]));
  const leads = await FreeDownloadLeadModel.find({ available: false, topperSlug: { $in: [...bySlug.keys()] }, createdAt: { $lte: new Date(Date.now() - HOUR) } })
    .sort({ createdAt: 1 }).lean<{ _id: unknown; email: string; topperSlug: string }[]>();
  return leads.filter((l) => !blocked(l.email)).map((l) => {
    const t = bySlug.get(l.topperSlug)!;
    const urls = t.freeAnswerCopyUrls?.length ? t.freeAnswerCopyUrls : [t.freeAnswerCopyUrl!];
    return {
      kind: "copy", email: l.email, ...copyReady({ email: l.email, topperName: displayName(t).replace(/\s+/g, " "), topperSlug: t.slug, urls }),
      done: () => FreeDownloadLeadModel.updateOne({ _id: l._id }, { $set: { available: true } }),
    };
  });
}

/** One follow-up, newest first, for people who only ever asked for free material and never heard from us again. */
async function materialJobs(blocked: (e: string) => boolean): Promise<Job[]> {
  const [leads, inNurture, pdfs] = await Promise.all([
    FreeMaterialLeadModel.find({ createdAt: { $lte: new Date(Date.now() - 24 * HOUR) } }, { email: 1, pdfSlug: 1, sentDay1FollowUp: 1, "profile.stage": 1 })
      .sort({ createdAt: -1 }).lean<{ email: string; pdfSlug: string; sentDay1FollowUp?: boolean; profile?: { stage?: string } }[]>(),
    NurtureCampaignModel.distinct("email") as Promise<string[]>,
    PDFModel.find({}, { slug: 1, title: 1, category: 1, downloadUrl: 1, imagekitUrl: 1, "resources.name": 1 })
      .lean<{ slug: string; title: string; category: string; downloadUrl?: string; imagekitUrl?: string; resources?: unknown[] }[]>(),
  ]);
  const skip = new Set([...inNurture, ...leads.filter((l) => l.sentDay1FollowUp).map((l) => l.email)]);
  const bySlug = new Map(pdfs.map((x) => [x.slug, x]));
  const jobs: Job[] = [];
  for (const l of leads) {
    if (skip.has(l.email) || blocked(l.email)) continue;
    const pdf = bySlug.get(l.pdfSlug) ?? bySlug.get(l.pdfSlug.replace(/-\d+$/, ""));
    if (!pdf) continue;
    skip.add(l.email);
    const base = { email: l.email, title: shortTitle(pdf.title), category: pdf.category, stage: l.profile?.stage };
    const hasFile = !!(pdf.resources?.length || pdf.downloadUrl || pdf.imagekitUrl);
    const alternatives = (ALTERNATIVES[pdf.slug] ?? pdfs.filter((x) => x.category === pdf.category && x.resources?.length).slice(0, 3).map((x) => x.slug))
      .map((s) => bySlug.get(s)).filter((x) => !!x).map((x) => ({ slug: x.slug, title: shortTitle(x.title) }));
    jobs.push({
      kind: "material", email: l.email, ...(hasFile ? materialFollowUp({ ...base, slug: pdf.slug }) : materialUnavailable({ ...base, alternatives })),
      done: () => FreeMaterialLeadModel.updateMany({ email: l.email }, { $set: { sentDay1FollowUp: true } }),
    });
  }
  return jobs;
}

/** The five-email series. New signups first, then the backlog waiting for the offer email, then the rest; newest first in each. */
async function nurtureJobs(blocked: (e: string) => boolean, limit: number): Promise<Job[]> {
  const total = NURTURE_EMAILS.length;
  const due = await NurtureCampaignModel.find({ completed: false, step: { $lt: total }, nextScheduledAt: { $lte: new Date() } })
    .lean<{ _id: unknown; email: string; step: number; topperName?: string; topperSlug?: string; createdAt: Date }[]>();
  const stop = due.filter((c) => blocked(c.email)).map((c) => c._id);
  if (stop.length) await NurtureCampaignModel.updateMany({ _id: { $in: stop } }, { $set: { completed: true } });
  const rank = (c: (typeof due)[number]) => (Date.now() - +new Date(c.createdAt) < FRESH_MS ? 0 : c.step === OFFER_STEP ? 1 : 2);
  const picked = due.filter((c) => !blocked(c.email)).sort((a, b) => rank(a) - rank(b) || +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, limit);

  return Promise.all(picked.map(async (c) => {
    // Older campaigns stored only the topper's name; recover the slug from the lead so email 1 can link back.
    let topperSlug = c.topperSlug || "";
    let topperName = c.topperName || "";
    if (!topperSlug) {
      const lead = await FreeDownloadLeadModel.findOne({ email: c.email }).sort({ createdAt: -1 }).lean<{ topperSlug?: string; topperName?: string }>();
      topperSlug = lead?.topperSlug || "";
      topperName = lead?.topperSlug ? lead.topperName || topperName : ""; // lead-form campaigns store a guide title here, not a person
    }
    const template = NURTURE_EMAILS[c.step];
    const nextStep = c.step + 1;
    return {
      kind: "nurture" as const, email: c.email, subject: template.subject, html: template.build({ email: c.email, topperName, topperSlug }),
      done: () => NurtureCampaignModel.updateOne({ _id: c._id }, {
        $set: { step: nextStep, nextScheduledAt: new Date(Date.now() + (NURTURE_EMAILS[nextStep]?.delayDays ?? 0) * 86400000), completed: nextStep >= total, topperSlug },
        $push: { sentAt: new Date() },
      }),
    };
  }));
}

/** Add `?dry=1` to see what a run would send without sending or changing any lead. */
export async function GET(req: NextRequest) {
  // Callers must send `Authorization: Bearer $CRON_SECRET`.
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rl = await checkRateLimit(req, "cron");
  if (rl) return rl;

  const dry = req.nextUrl.searchParams.get("dry") === "1";
  const startedAt = Date.now();
  try {
    await connectDB();
    const bounced = dry ? 0 : await suppressBounced();
    const blocked = await blockedEmails();
    const [copy, material] = await Promise.all([copyReadyJobs(blocked), materialJobs(blocked)]);

    // One email per person per run.
    const seen = new Set<string>();
    const unique = (jobs: Job[], max: number) => {
      const out: Job[] = [];
      for (const j of jobs) {
        if (out.length >= max) break;
        if (seen.has(j.email)) continue;
        seen.add(j.email);
        out.push(j);
      }
      return out;
    };
    const batch = unique(copy, MAX_COPY_READY);
    batch.push(...unique(material, Math.min(MAX_MATERIAL, DAILY - batch.length)));
    const room = DAILY - batch.length;
    if (room > 0 && !dry) batch.push(...unique(await nurtureJobs(blocked, room + batch.length), room));

    const count = (kind: Job["kind"]) => batch.filter((j) => j.kind === kind).length;
    if (dry) return NextResponse.json({ dry: true, waiting: { copy: copy.length, material: material.length }, wouldSend: { copy: count("copy"), material: count("material"), nurture: room }, subjects: [...new Set(batch.map((j) => j.subject))].slice(0, 40) });

    let sent = 0;
    const errors: string[] = [];
    for (const job of batch) {
      try {
        const result = await sendEmail({ to: job.email, subject: job.subject, html: job.html, replyTo: process.env.EMAIL_FROM || "hello@upscprepnotes.in", headers: unsubscribeHeaders(job.email) });
        // Resend reports failures in the result instead of throwing.
        if (result && "error" in result && result.error) {
          const e = result.error as { name?: string; message?: string };
          errors.push(`${job.email}: ${e.message || "Resend rejected the email"}`);
          if (/quota|rate_limit/i.test(e.name || "")) break; // leave what is left of the day for orders and downloads
          if (/invalid.*to.*field/i.test(e.message || "")) await EmailSuppressionModel.updateOne({ email: job.email }, { $setOnInsert: { email: job.email, reason: "invalid" } }, { upsert: true });
          continue;
        }
        await job.done();
        sent++;
      } catch (err) {
        errors.push(`${job.email}: ${err instanceof Error ? err.message : "failed"}`);
      }
    }

    const note = `copy ready ${count("copy")}, material ${count("material")}, nurture ${count("nurture")}, bounced ${bounced}`;
    await logCronRun("nurture", startedAt, { ok: errors.length === 0 || sent > 0, sent, skipped: 0, checked: batch.length, note, errors });
    return NextResponse.json({ sent, note, errors: errors.length ? errors : undefined });
  } catch (err) {
    console.error("Nurture cron error:", err);
    await logCronRun("nurture", startedAt, { ok: false, errors: [err instanceof Error ? err.message : "Cron failed"] });
    return NextResponse.json({ error: "Cron failed" }, { status: 500 });
  }
}
