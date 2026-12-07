import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { PageHero } from "@/components/PageHero";
import { ServiceAside } from "@/components/ServiceAside";

export function ServiceDetail({
  title,
  lede,
  points,
  active,
  panel,
  image,
  imageAlt = "",
}: {
  title: string;
  lede: string;
  points: { title: string; copy: string }[];
  active: string;
  panel?: ReactNode;
  image?: string;
  imageAlt?: string;
}) {
  return (
    <>
      <PageHero title={title} kicker="Services" image={image} imageAlt={imageAlt} />
      <section className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[280px_1fr]">
        <ServiceAside active={active} />
        <article className="space-y-8">
          <div>
            <h2 className="text-3xl font-bold tracking-tight text-navy sm:text-4xl">{title}</h2>
            <p className="mt-4 max-w-2xl text-base leading-8 font-medium text-muted">{lede}</p>
          </div>
          {image ? (
            <div className="relative h-56 overflow-hidden rounded-2xl sm:h-72">
              <Image src={image} alt={imageAlt} fill className="object-cover" sizes="(min-width: 1024px) 60vw, 100vw" />
            </div>
          ) : null}
          {panel}
          <div className="grid gap-4 sm:grid-cols-2">
            {points.map((point) => (
              <div key={point.title} className="rounded-2xl border border-navy/10 bg-white p-5 shadow-sm">
                <h3 className="text-lg font-bold text-navy">{point.title}</h3>
                <p className="mt-2 text-sm leading-7 font-medium text-muted">{point.copy}</p>
              </div>
            ))}
          </div>
          <Link
            href="/contact"
            className="inline-flex rounded-lg bg-navy px-6 py-3 text-sm font-bold text-white transition hover:bg-navy-deep"
          >
            Ask the duty desk
          </Link>
        </article>
      </section>
    </>
  );
}
