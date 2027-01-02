"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { brandFonts } from "@/components/brand/fonts";
import { indianMobile } from "@/lib/phone";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface Props {
  /** "email": ask where to send the files, before the payment window. "failed": the payment did not go through. */
  step: "email" | "failed";
  amount: number;
  /** What the bank or UPI app said, for the "failed" step. */
  reason?: string;
  onContact: (email: string, phone: string) => void;
  onRetry: (upiFirst: boolean) => void;
  onClose: () => void;
}

/**
 * The small window before and after Razorpay. It is a native modal dialog, so it must be closed before
 * Razorpay opens: anything in the browser's top layer would sit above the payment window and block it.
 */
export default function CheckoutDialog({ step, amount, reason, onContact, onRetry, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [invalid, setInvalid] = useState<"email" | "phone" | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    // showModal focuses the close button first; put the buyer on the field or the main button instead.
    d?.querySelector<HTMLElement>("[data-first]")?.focus();
    return () => d?.close();
  }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    const value = email.trim().toLowerCase();
    if (!EMAIL_RE.test(value)) {
      setInvalid("email");
      document.getElementById(`${id}-email`)?.focus();
      return;
    }
    const mobile = indianMobile(phone);
    if (phone.trim() && !mobile) {
      setInvalid("phone");
      document.getElementById(`${id}-phone`)?.focus();
      return;
    }
    onContact(value, mobile);
  }

  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
      className={`up ${brandFonts} mx-auto mt-[10vh] w-[calc(100%-32px)] max-w-[420px] rounded-[28px] p-0 text-left shadow-[0_24px_64px_-16px_rgba(11,12,16,0.5)] backdrop:bg-[rgba(11,12,16,0.55)] sm:my-auto`}
    >
      <div className="relative p-6 sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full text-[var(--ink-2)] hover:bg-[var(--canvas)]"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>

        {step === "email" ? (
          <form onSubmit={submit} noValidate>
            <h2 id={`${id}-title`} className="t-head pr-10 text-[24px]">Where should we send your files?</h2>
            <label htmlFor={`${id}-email`} className="mt-5 block text-s font-bold">Email address</label>
            <input
              id={`${id}-email`}
              data-first
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setInvalid(null);
              }}
              aria-invalid={invalid === "email"}
              aria-describedby={`${id}-help`}
              className={`mt-2 h-12 w-full rounded-full bg-white px-5 text-m text-[var(--ink)] outline-none placeholder:text-[var(--muted)] ${invalid === "email" ? "shadow-[0_0_0_2px_var(--mark-deep)]" : "shadow-[0_0_0_1px_var(--line-2)] focus:shadow-[0_0_0_2px_var(--accent)]"}`}
            />
            <p id={`${id}-help`} role={invalid === "email" ? "alert" : undefined} className={`mt-2 text-s ${invalid === "email" ? "font-bold text-[var(--mark-deep)]" : "text-[var(--ink-2)]"}`}>
              {invalid === "email" ? "Please enter a valid email address." : "Your download link and any update about this order go here."}
            </p>
            <label htmlFor={`${id}-phone`} className="mt-4 block text-s font-bold">
              Mobile number <span className="font-normal text-[var(--ink-2)]">(optional)</span>
            </label>
            <div className={`mt-2 flex h-12 items-center rounded-full bg-white ${invalid === "phone" ? "shadow-[0_0_0_2px_var(--mark-deep)]" : "shadow-[0_0_0_1px_var(--line-2)] focus-within:shadow-[0_0_0_2px_var(--accent)]"}`}>
              <span className="pl-5 pr-2 text-m font-bold text-[var(--ink-2)]">+91</span>
              <input
                id={`${id}-phone`}
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="10-digit number"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setInvalid(null);
                }}
                aria-invalid={invalid === "phone"}
                aria-describedby={`${id}-phone-help`}
                className="h-full min-w-0 flex-1 rounded-r-full bg-transparent pr-5 text-m text-[var(--ink)] outline-none placeholder:text-[var(--muted)]"
              />
            </div>
            <p id={`${id}-phone-help`} role={invalid === "phone" ? "alert" : undefined} className={`mt-2 text-s ${invalid === "phone" ? "font-bold text-[var(--mark-deep)]" : "text-[var(--ink-2)]"}`}>
              {invalid === "phone" ? "Enter the 10 digits, or leave it empty." : "Add it to go straight to UPI and cards. If you skip it, the payment window will ask."}
            </p>
            <button type="submit" data-track="checkout-email-continue" className="btn btn-blue mt-5 w-full justify-center">
              Continue to pay ₹{amount.toLocaleString("en-IN")}
            </button>
          </form>
        ) : (
          <div>
            <h2 id={`${id}-title`} className="t-head pr-10 text-[24px]">Payment didn&apos;t go through</h2>
            {reason && <p className="mt-3 text-m text-[var(--ink-2)]">{reason}</p>}
            <p className="mt-3 text-s text-[var(--ink-2)]">
              If money left your account, don&apos;t pay again. Write to hello@upscprepnotes.in and we will check it.
            </p>
            <button type="button" data-first onClick={() => onRetry(true)} data-track="checkout-retry-upi" className="btn btn-blue mt-5 w-full justify-center">
              Try again with UPI
            </button>
            <button type="button" onClick={() => onRetry(false)} data-track="checkout-retry-other" className="btn btn-paper mt-3 w-full justify-center">
              Use another method
            </button>
          </div>
        )}
      </div>
    </dialog>,
    document.body,
  );
}
