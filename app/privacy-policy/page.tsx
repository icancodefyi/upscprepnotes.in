import type { Metadata } from "next";
import LegalPage from "@/components/legal/LegalPage";
import { BreadcrumbSchema } from "@/components/BreadcrumbSchema";

export const metadata: Metadata = {
  title: "Privacy Policy — UPSCPrepNotes",
  description:
    "Information regarding analytics, usage data, and platform privacy.",
  alternates: {
    canonical: "https://upscprepnotes.in/privacy-policy",
  },
  openGraph: {
  title: "Privacy Policy — UPSC Study Material Platform",
    description:
      "Information regarding analytics, usage data, and platform privacy.",
    url: "https://upscprepnotes.in/privacy-policy",
  },
};

export default function PrivacyPolicyPage() {
  return (
    <>
      <BreadcrumbSchema
        items={[
          { name: "Home", href: "/" },
          { name: "Privacy Policy", href: "/privacy-policy" },
        ]}
      />
      <LegalPage
        title="Privacy Policy"
        description="Information regarding analytics, usage data, and platform privacy."
      >
      <section className="space-y-5">
        <h2 className="text-2xl font-semibold">Information We Collect</h2>
        <p className="leading-8 text-zinc-700">
          UPSCPrepNotes collects minimal information necessary for platform
          operation and improvement. This includes anonymous usage data such
          as page views, browser type, device category, and general geographic
          location (at the country, state or city level).
        </p>
        <p className="leading-8 text-zinc-700">
          We collect personal information only when you give it to us: your
          email address as soon as you enter it in a request form, even if you
          do not finish the request, so that we can send what you asked for;
          your email address when you subscribe or start buying a
          product, with your mobile number if you add it, so that we can deliver
          the order and help if the payment is not finished; and your WhatsApp number and answers to a few questions when
          you request a free copy. We use these to send what you asked for and
          study updates that match your answers. You can stop those updates at
          any time.
        </p>
        <p className="leading-8 text-zinc-700">
          When you request a free copy we also record an approximate location
          (country, state and city), worked out from your internet connection at
          that moment. It is an estimate, not your address, and we do not store
          your IP address. We do not sell this information or share it with
          third parties. If we ever share leads with anyone outside UPSCPrepNotes,
          we will ask for your consent first and this policy will be updated.
        </p>
        <p className="leading-8 text-zinc-700">
          No sensitive personal information is knowingly collected, stored, or
          processed through this platform.
        </p>
      </section>

      <section className="space-y-5">
        <h2 className="text-2xl font-semibold">How We Use Information</h2>
        <p className="leading-8 text-zinc-700">
          Usage data is used exclusively for:
        </p>
        <ul className="list-disc pl-6 text-zinc-700 space-y-2">
          <li>Measuring traffic patterns and popular content to improve the platform</li>
          <li>Identifying technical issues such as broken pages or slow load times</li>
          <li>Understanding broad user demographics to guide content development</li>
        </ul>
        <p className="leading-8 text-zinc-700">
          We do not sell, rent, or share personal information with third parties
          for their marketing purposes.
        </p>
      </section>

      <section className="space-y-5">
        <h2 className="text-2xl font-semibold">How we measure usage</h2>
        <p className="leading-8 text-zinc-700">
          We run our own first-party analytics and do not use Google Analytics, Microsoft
          Clarity or similar third-party trackers. On the live site we record which pages are
          opened, clicks and scrolling, searches typed into our search boxes, the questions
          you send to the Ask AI mentor, form activity, and basic device and browser details,
          so we can see what students need and fix what is broken. Your IP address is stored
          only as a salted hash, and emails or phone numbers typed into free text are removed.
          Your email is linked to your activity only when you give it to us in a form. We
          honour the browser Do Not Track and Global Privacy Control signals, and the
          data is deleted after about 13 months.
        </p>
      </section>

      <section className="space-y-5">
        <h2 className="text-2xl font-semibold">Third-Party Services</h2>
        <p className="leading-8 text-zinc-700">
          UPSCPrepNotes uses the following third-party service, which has its
          own privacy policy:
        </p>
        <ul className="list-disc pl-6 text-zinc-700 space-y-2">
          <li>
            <strong>Groq AI</strong> — used to power the Ask AI feature. Conversations
            submitted through the AI interface are processed by Groq&apos;s API. We do not
            store the content of these conversations beyond the current session unless
            explicitly saved by the user. Review Groq&apos;s privacy policy for details on
            their data handling.
          </li>
        </ul>
      </section>

      <section className="space-y-5">
        <h2 className="text-2xl font-semibold">Cookies</h2>
        <p className="leading-8 text-zinc-700">
          UPSCPrepNotes uses limited first-party cookies to improve the platform
          experience. Here is what we set:
        </p>
        <ul className="list-disc pl-6 text-zinc-700 space-y-2">
          <li>
            <strong>_vid</strong> — a randomly generated visitor identifier that
            persists for one year. It allows us to recognise returning users
            across sessions and to provide continuity for features like the Ask
            AI chat history. No personal information is stored in this cookie.
          </li>
        </ul>
        <p className="leading-8 text-zinc-700">
          You can configure your browser to reject cookies or notify you when a
          cookie is set. Disabling cookies will not affect your ability to browse
          the platform, though your Ask
          AI chat history will reset on each visit.
        </p>
      </section>

      <section className="space-y-5">
        <h2 className="text-2xl font-semibold">Data Security</h2>
        <p className="leading-8 text-zinc-700">
          We implement standard security measures to protect any information
          collected through the platform. This includes HTTPS encryption for all
          data transmitted between your browser and our servers.
        </p>
        <p className="leading-8 text-zinc-700">
          However, no method of electronic storage or transmission is completely
          secure. While we strive to protect your information, we cannot guarantee
          absolute security.
        </p>
      </section>

      <section className="space-y-5">
        <h2 className="text-2xl font-semibold">Your Rights</h2>
        <p className="leading-8 text-zinc-700">
          Depending on your jurisdiction, you may have the right to:
        </p>
        <ul className="list-disc pl-6 text-zinc-700 space-y-2">
          <li>Request information about what data we hold about you</li>
          <li>Request deletion of your data</li>
          <li>Opt out of analytics tracking (via browser settings or Do Not Track headers)</li>
        </ul>
        <p className="leading-8 text-zinc-700">
          To exercise any of these rights, please contact us at the email address
          listed on our Contact page.
        </p>
      </section>

      <section className="space-y-5">
        <h2 className="text-2xl font-semibold">Changes to This Policy</h2>
        <p className="leading-8 text-zinc-700">
          We may update this Privacy Policy from time to time. Changes will be
          posted on this page with an updated effective date. We encourage you
          to review this policy periodically.
        </p>
        <p className="leading-8 text-zinc-700">
          This policy was last updated on June 5, 2026.
        </p>
      </section>
      </LegalPage>
    </>
  );
}
