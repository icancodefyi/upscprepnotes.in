import { getProductBySlug } from "@/lib/store-products";
import { productForMaterial } from "@/lib/rail";
import { layout, p, ul, button, link } from "@/lib/email-layout";

type Mail = { subject: string; html: string };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** One plain paragraph about one product that fits the reader. Price comes from the store. */
const OFFER_LINE: Record<string, string> = {
  "upsc-interview-pack": "If you have an interview coming up, our Interview Pack has 347 questions from 14 real 2026 board interviews, a DAF worksheet and a 30-day plan.",
  "government-schemes-compilation": "If schemes are a weak spot, our Government Schemes Compilation puts them in one PDF, sorted by ministry, with the objective, features and beneficiaries of each.",
  "answer-copies-compilation": "If you are writing answers too, our compilation has 63 handwritten copies from 27 toppers, GS1 to GS4 and Essay, each with name, rank and year.",
};

function offer(slug: string, campaign: string): string {
  const product = getProductBySlug(slug);
  const line = OFFER_LINE[slug];
  if (!product || product.comingSoon || !line) return "";
  return p(`${line} It is <strong>₹${product.price}, one time</strong>, with a 7-day refund. <a href="${link(`/store/${slug}`, campaign)}">See what is inside</a>.`);
}

const TIPS: Record<string, string> = {
  "test-series": "One way to use it: sit one full paper with a timer, then spend the same amount of time on the questions you got wrong. Two papers done this way teach more than ten you only read.",
  "current-affairs": "One way to use it: read one month, close it, and write down ten things you remember. Whatever you could not recall is what to revise.",
};
TIPS.magazines = TIPS["current-affairs"];
const DEFAULT_TIP = `One way to use it: finish one chapter, then solve the <a href="${link("/pyq", "material-1")}">past UPSC questions</a> on that topic before you start the next.`;

/** The one follow-up for people who asked for a free material. */
export function materialFollowUp(c: { email: string; title: string; slug: string; category: string; stage?: string }): Mail {
  const product = c.stage === "Interview stage" ? "upsc-interview-pack" : productForMaterial(c.category);
  return {
    subject: `Your link to ${c.title}`,
    html: layout({
      email: c.email,
      preheader: "In case you lost it or could not finish the form.",
      body:
        p("Hi,") +
        p(`You asked us for <strong>${esc(c.title)}</strong>. If you lost the link, or the form got in the way, the page is here. It is free.`) +
        button(link(`/free-materials/${c.slug}`, "material-1"), "Open the page") +
        p(TIPS[c.category] ?? DEFAULT_TIP) +
        offer(product, "material-1"),
    }),
  };
}

/** For people who asked for a material we never had a file for. */
export function materialUnavailable(c: { email: string; title: string; alternatives: { slug: string; title: string }[]; stage?: string; category: string }): Mail {
  return {
    subject: "Sorry, that download never worked. Here is what does",
    html: layout({
      email: c.email,
      preheader: "Our mistake, with free files you can open today.",
      body:
        p("Hi,") +
        p(`You tried to get <strong>${esc(c.title)}</strong> from us. We did not have the file, and our page should have said so instead of asking for your details. Sorry about that.`) +
        p("These are free, and they open:") +
        ul(c.alternatives.map((a) => `<a href="${link(`/free-materials/${a.slug}`, "material-sorry")}">${esc(a.title)}</a>`)) +
        offer(c.stage === "Interview stage" ? "upsc-interview-pack" : productForMaterial(c.category), "material-sorry"),
    }),
  };
}

/** For people who asked for a topper's copy, once we have it. */
export function copyReady(c: { email: string; topperName: string; topperSlug: string; urls: string[] }): Mail {
  const files = c.urls.length > 1 ? ul(c.urls.map((u, i) => `<a href="${esc(u)}">Copy ${i + 1}</a>`)) : "";
  return {
    subject: `${c.topperName}'s answer copy is here`,
    html: layout({
      email: c.email,
      preheader: "The copy you asked for. Free, opens straight away.",
      body:
        p("Hi,") +
        p(`You asked us for <strong>${esc(c.topperName)}</strong>'s answer copy. We have it now, and it is free.`) +
        (files || button(esc(c.urls[0]), "Open the copy")) +
        p(`Their marks and strategy are on <a href="${link(`/upsc-topper/${c.topperSlug}`, "copy-ready")}">the topper page</a>.`) +
        offer("answer-copies-compilation", "copy-ready"),
    }),
  };
}
