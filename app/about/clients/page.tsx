import type { Metadata } from "next";
import Image from "next/image";
import { ClientCarousel } from "@/components/ClientCarousel";
import { PageHero } from "@/components/PageHero";

export const metadata: Metadata = {
  title: "Our Clients",
};

export default function ClientsPage() {
  return (
    <>
      <PageHero
        title="Our Clients"
        kicker="Who we sit with"
        image="/images/iso.jpg"
        imageAlt="Inspectors meeting with client teams"
      />
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="relative mb-10 h-56 overflow-hidden rounded-2xl sm:h-72">
          <Image
            src="/images/training.jpg"
            alt="GTI inspectors working with client crews"
            fill
            className="object-cover"
            sizes="100vw"
          />
        </div>
        <ClientCarousel />
        <div className="mx-auto mt-10 max-w-3xl space-y-4 text-base leading-8 font-medium text-muted">
          <p>We work with engineering and contracting teams based in Saudi Arabia.</p>
          <p>
            Those organisations run plants, ports, and builds. The surveys and courses we deliver sit inside their own safety and maintenance plans.
          </p>
          <p>The list grows when a new site asks for the same standard of report. We would rather keep a few long relationships than collect names.</p>
        </div>
      </section>
    </>
  );
}
