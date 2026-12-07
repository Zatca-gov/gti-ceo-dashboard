import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CertificateVerifyForm } from "@/components/CertificateVerifyForm";
import { PageHero } from "@/components/PageHero";

export const metadata: Metadata = {
  title: "Verification",
  description: "Look up a card or certificate issued by Gulf Technical Inspection.",
};

export default function VerificationPage() {
  return (
    <>
      <PageHero
        title="Verification"
        kicker="Certificate desk"
        image="/images/certificate-verification.jpg"
        imageAlt="Certificate verification at the GTI desk"
      />
      <section className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <h2 className="text-3xl font-bold tracking-tight text-navy sm:text-4xl">Certificate Verification</h2>
        <p className="mt-4 max-w-2xl text-base leading-8 font-medium text-muted">
          Scan the QR code on a GTI card or certificate to open this page, then enter the number below to see
          the verified certificate — who it was issued to, what it covers, and when it expires.
        </p>
        <div className="mt-8">
          <Suspense
            fallback={
              <div className="rounded-2xl border border-navy/10 bg-white p-6 shadow-sm sm:p-8">
                <p className="text-sm font-medium text-muted">Loading verification form…</p>
              </div>
            }
          >
            <CertificateVerifyForm />
          </Suspense>
        </div>
        <Link
          href="/contact"
          className="mt-8 inline-flex rounded-lg bg-navy px-6 py-3 text-sm font-bold text-white transition hover:bg-navy-deep"
        >
          Ask the duty desk
        </Link>
      </section>
    </>
  );
}
