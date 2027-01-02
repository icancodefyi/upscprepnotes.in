"use client";

import posthog from "posthog-js";
import { useState, useEffect, useRef } from "react";
import { track, flush, identify, getSessionId, getVisitorId } from "@/lib/track";
import { loadRazorpay, type RazorpayPaymentResponse } from "@/lib/razorpay-client";
import { PROFILE_KEY } from "@/lib/lead-profile";
import { indianMobile } from "@/lib/phone";
import CheckoutDialog from "./CheckoutDialog";

interface CartItem {
  slug: string;
  quantity: number;
  price: number;
}

interface Props {
  amount: number;
  note?: string;
  className?: string;
  tracking?: string;
  items?: CartItem[];
  productSlug?: string;
  children?: React.ReactNode;
  email?: string;
}

function getStoredEmail(): string {
  if (typeof window === "undefined") return "";
  try { return localStorage.getItem("upsc-email") || ""; } catch { return ""; }
}

/** The number they gave at an earlier checkout, or in the free download form with this same email. */
function getStoredPhone(email: string): string {
  try {
    const own = indianMobile(localStorage.getItem("upsc-phone"));
    if (own) return own;
    const form = JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}");
    return String(form.email || "").trim().toLowerCase() === email ? indianMobile(form.phone) : "";
  } catch {
    return "";
  }
}

function storeContact(email: string, phone: string) {
  try {
    localStorage.setItem("upsc-email", email);
    if (phone) localStorage.setItem("upsc-phone", phone);
    else localStorage.removeItem("upsc-phone");
  } catch {
    /* storage blocked: the order still has it */
  }
}

/** What create-order returns. Kept so a retry pays the same order instead of starting a second one. */
interface StartedOrder {
  order_id: string;
  amount: number;
  currency: string;
  key_id: string;
  ref: string;
}

/** Puts UPI at the top of the payment window and keeps every other method below it. */
const UPI_FIRST = {
  display: {
    blocks: { upi: { name: "Pay with UPI", instruments: [{ method: "upi" }] } },
    sequence: ["block.upi"],
    preferences: { show_default_blocks: true },
  },
};

/** Tells the server what happened in the payment window. Best effort: it never blocks the buyer. */
function reportPayment(ref: string, kind: "failed" | "dismissed", reason?: string) {
  try {
    const body = JSON.stringify({ ref, kind, reason });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/razorpay/event", new Blob([body], { type: "application/json" }));
    else fetch("/api/razorpay/event", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch {
    /* ignore */
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Opens the Razorpay payment window on this page. If we already know the buyer's email it opens straight
 * away; otherwise a small window asks for it once, and it is saved on the order before Razorpay opens, so
 * an unfinished payment can still get a reminder. The server sets the price from the product list and
 * delivers the files after payment (webhook plus the order page).
 */
export default function PayButton({
  amount,
  note,
  className = "",
  tracking,
  items,
  productSlug,
  children,
  email: propEmail,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [step, setStep] = useState<"email" | "failed" | null>(null);
  const [failReason, setFailReason] = useState("");
  const started = useRef<{ order: StartedOrder; email: string; phone: string } | null>(null);
  // A remembered email skips our question and pre-fills the payment window, where the buyer can still edit it.
  const [saved, setSaved] = useState("");
  useEffect(() => {
    setSaved(getStoredEmail());
  }, []);

  // Coming back to this page with the browser's back button can restore a stuck spinner. Reset it.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setLoading(false);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  const slugs = (items || (productSlug ? [{ slug: productSlug }] : [])).map((i) => i.slug);

  function openWindow(order: StartedOrder, email: string, phone: string, upiFirst = false) {
    const RazorpayCtor = window.Razorpay;
    if (!RazorpayCtor) throw new Error("The payment window could not load. Please try again.");

    let failed = false;
    const rzp = new RazorpayCtor({
      key: order.key_id,
      amount: order.amount,
      currency: order.currency,
      order_id: order.order_id,
      name: "UPSCPrepNotes",
      description: note || "Study material",
      // With both filled in, Razorpay skips its own contact page and opens on the payment methods.
      prefill: { email, ...(phone ? { contact: `+91${phone}` } : {}) },
      theme: { color: "#1f3fd6" },
      ...(upiFirst ? { config: UPI_FIRST } : {}),
      handler: async (response: RazorpayPaymentResponse) => {
        try {
          const v = await fetch("/api/razorpay/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(response),
          });
          // 202 means the bank is still capturing the payment; the order page waits for it.
          if ((v.ok && (await v.json()).success) || v.status === 202) {
            window.location.assign(`/store/success?ref=${encodeURIComponent(order.ref)}`);
            return;
          }
          setLoading(false);
          setError("We could not confirm this payment yet. If money was taken, your download link will still arrive by email.");
        } catch {
          setLoading(false);
          setError("Network problem while confirming the payment. Check your email for the download link.");
        }
      },
      modal: {
        ondismiss: () => {
          reportPayment(order.ref, "dismissed");
          setLoading(false);
          // After a failed attempt, say so and offer a retry. Otherwise they simply closed the window.
          if (failed) setStep("failed");
          else setNotice("Payment cancelled. You have not been charged.");
        },
      },
    });
    // Razorpay keeps its window open after a failure so the buyer can retry there. Ours waits until it closes.
    rzp.on("payment.failed", (r) => {
      failed = true;
      setFailReason(r.error?.description || "");
      reportPayment(order.ref, "failed", r.error?.description);
    });
    rzp.open();
  }

  function showStartError(err: unknown, status: number) {
    const reason = err instanceof Error ? err.message : "unknown";
    posthog.capture("checkout_failed", { item_slugs: slugs, total_amount: amount, tracking, status, reason });
    track("checkout_failed", { items: slugs, amount, tracking, status, reason });
    flush();
    setError(
      reason.startsWith("Payment could not") || reason.includes("payment window")
        ? reason
        : "We couldn't open the payment window. Please tap the button again, or email hello@upscprepnotes.in.",
    );
    setLoading(false);
  }

  async function startCheckout(email: string, phone: string) {
    setStep(null);
    setLoading(true);
    setError("");
    setNotice("");

    let status = 0;
    try {
      // The order, with the email on it, is saved even if Razorpay's script is slow or blocked.
      const script = loadRazorpay();
      script.catch(() => {});
      const res = await fetch("/api/razorpay/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: slugs, email, phone: phone || undefined, visitorId: getVisitorId(), sessionId: getSessionId() }),
      });
      status = res.status;
      const order = await res.json().catch(() => ({}));
      if (!res.ok || !order.order_id) throw new Error(order.error || "Payment could not be started");
      started.current = { order, email, phone };
      identify(email, "checkout");
      await script;

      track("checkout_redirect", { items: slugs, amount, tracking });
      flush(true);
      openWindow(order, email, phone);
    } catch (err) {
      showStartError(err, status);
    }
  }

  function handlePay() {
    const knownEmail = (propEmail || saved || getStoredEmail()).trim().toLowerCase();
    const email = EMAIL_RE.test(knownEmail) ? knownEmail : "";

    track("buy_click", { items: slugs, amount, tracking, has_email: !!email });
    posthog.capture("cart_checkout_clicked", { total_amount: amount, item_slugs: slugs, item_count: slugs.length, tracking });

    if (slugs.length === 0) {
      setError("Nothing to check out. Please refresh the page and try again.");
      return;
    }
    if (email) {
      startCheckout(email, getStoredPhone(email));
      return;
    }
    setError("");
    setNotice("");
    loadRazorpay().catch(() => {}); // get it ready while they type
    track("checkout_email_shown", { items: slugs, tracking });
    setStep("email");
  }

  function handleContact(email: string, phone: string) {
    storeContact(email, phone);
    setSaved(email);
    track("checkout_email_saved", { items: slugs, tracking, has_phone: !!phone });
    startCheckout(email, phone);
  }

  function handleRetry(upiFirst: boolean) {
    const last = started.current;
    if (!last) return;
    track("checkout_retry", { items: slugs, tracking, upi: upiFirst });
    setStep(null);
    setLoading(true);
    // Next tick: our dialog has to be gone before Razorpay opens, or it would sit on top of it.
    setTimeout(() => {
      try {
        openWindow(last.order, last.email, last.phone, upiFirst);
      } catch (err) {
        showStartError(err, 0);
      }
    }, 0);
  }

  return (
    <>
      <button
        type="button"
        onClick={handlePay}
        data-track={tracking}
        disabled={loading}
        aria-busy={loading}
        className={className}
      >
        {loading ? (
          <span className="inline-flex items-center gap-2">
            <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Opening payment…
          </span>
        ) : (
          children || `Pay ₹${amount}`
        )}
      </button>

      {step && (
        <CheckoutDialog
          key={step}
          step={step}
          amount={amount}
          reason={failReason}
          onContact={handleContact}
          onRetry={handleRetry}
          onClose={() => {
            if (step === "email") track("checkout_email_closed", { items: slugs, tracking });
            setStep(null);
          }}
        />
      )}
      {notice && !error && (
        <p role="status" className="mt-2 text-s text-[var(--ink-2)]">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-s font-bold text-[var(--mark-deep)]">
          {error}
        </p>
      )}
    </>
  );
}
