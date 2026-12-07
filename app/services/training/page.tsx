import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PageHero } from "@/components/PageHero";
import { ServiceAside } from "@/components/ServiceAside";
import { company, whatsAppHref } from "@/lib/site";

export const metadata: Metadata = {
  title: "Training Service",
};

const courses = [
  "IADC drilling programs",
  "OSHA-aligned safety programs",
  "IOSH-style health and safety programs",
  "Medic first aid",
  "Operator training and certification",
  "Rigger and scaffolding training",
  "Fire warden training",
  "Fire warden and emergency evacuation",
  "Electrical safety for engineers and supervisors",
  "Electrical safety specialist",
  "Fire safety training and drill",
  "Safety supervision and leadership",
  "Accident investigation",
  "Electrical safety awareness",
  "Hazard communication awareness",
  "Hazardous waste operations awareness",
  "Project management",
  "HACCP, level 1 to level 4",
  "Food safety, level 1 to level 4",
  "Health and safety, level 1 to level 4",
  "Fire safety courses",
  "First aid, CPR, and AED",
  "Auditing and inspections",
  "Hospitality and catering",
  "Customer service",
  "Risk assessment",
  "COSHH, manual handling, and work at height",
  "ISO 9001 lead auditor",
  "ISO 14001 lead auditor",
  "ISO 45001 lead auditor",
];

export default function TrainingPage() {
  return (
    <>
      <PageHero title="Training Service" image="/images/training.jpg" imageAlt="A crew in a training room" />
      <section className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[280px_1fr]">
        <ServiceAside active="/services/training" />
        <article>
          <div className="relative mb-8 h-56 overflow-hidden rounded-2xl sm:h-72">
            <Image
              src="/images/iso.jpg"
              alt="Inspectors learning together over technical drawings"
              fill
              className="object-cover"
              sizes="(min-width: 1024px) 60vw, 100vw"
            />
          </div>
          <h2 className="text-3xl font-bold text-navy">Gulf training services</h2>
          <p className="mt-4 text-base leading-8 font-medium text-muted">
            Courses are built for people who inspect, supervise, or operate equipment. Trainers work through practical exercises and short case studies, and each program ends with a record of what the group covered.
          </p>
          <ol className="mt-8 grid gap-3 sm:grid-cols-2">
            {courses.map((course, index) => (
              <li key={course} className="flex gap-3 rounded-xl border border-navy/10 bg-white px-4 py-3 text-sm font-medium text-navy shadow-sm">
                <span className="font-bold text-sky">{index + 1}.</span>
                {course}
              </li>
            ))}
          </ol>
          <p className="mt-8 text-base leading-8 font-medium text-muted">
            Pick a program for a certificate, a site rule, or a crew that needs the same method. Call{" "}
            <a
              href={whatsAppHref(company.phones[0])}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-sky"
            >
              {company.phones[0]}
            </a>{" "}
            for the next dates.
          </p>
          <Link href="/contact" className="mt-6 inline-flex rounded-lg bg-navy px-6 py-3 text-sm font-bold text-white transition hover:bg-navy-deep">
            Ask for dates
          </Link>
        </article>
      </section>
    </>
  );
}
