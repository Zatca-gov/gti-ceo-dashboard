import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PageHero } from "@/components/PageHero";

export const metadata: Metadata = {
  title: "Careers",
};

const pillars = [
  {
    title: "Safety first",
    copy: "The well-being of the crew, the client, and the people nearby is the first filter on a job. Surveyors are expected to stop, note the risk, and say so.",
  },
  {
    title: "Pursuit of excellence",
    copy: "Training, a second read of the report, and a habit of comparing the work with current practice are how the desk stays sharp.",
  },
  {
    title: "Collaboration",
    copy: "A finding is better when the surveyor, the reviewer, and the client have all seen it. We ask what the site actually needs before we write the scope.",
  },
];

const roles = [
  { title: "Field inspector", place: "Dammam", note: "Lifting gear and crane surveys, with overnight stays on the coast when a shutdown needs it." },
  { title: "Training coordinator", place: "Riyadh", note: "Schedule courses, prepare rooms, and keep attendance records tidy for client files." },
  { title: "Report reviewer", place: "Jeddah", note: "Read survey notes before they go out and check that photos match the findings." },
];

export default function CareersPage() {
  return (
    <>
      <PageHero title="Careers" kicker="Join the desk" image="/images/training.jpg" imageAlt="Inspectors collaborating in a briefing room" />
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="grid items-center gap-8 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-bold text-navy">Our working culture</h2>
            <p className="mt-3 max-w-3xl text-base leading-8 font-medium text-muted">
              Three habits shape the desk: safety, a high standard of work, and doing the job with other people rather than around them. They show up in how we speak to clients and how we treat one another.
            </p>
          </div>
          <div className="relative h-56 overflow-hidden rounded-2xl sm:h-64">
            <Image src="/images/iso.jpg" alt="Team reviewing standards together" fill className="object-cover" sizes="50vw" />
          </div>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {pillars.map((item, index) => (
            <article key={item.title} className="rounded-2xl border border-navy/10 bg-white p-6 shadow-sm">
              <p className="text-xs font-bold tracking-[0.22em] text-amber uppercase">0{index + 1}</p>
              <h3 className="mt-2 text-2xl font-bold text-navy">{item.title}</h3>
              <p className="mt-3 text-sm leading-7 font-medium text-muted">{item.copy}</p>
            </article>
          ))}
        </div>
        <blockquote className="mt-8 rounded-2xl border border-sky/20 bg-sky-soft p-8 text-lg leading-8 font-semibold text-navy">
          Join a desk that trains you, reviews your work, and sends you to sites where the record matters. Safety and a clear report are the job.
        </blockquote>
        <h2 className="mt-12 text-3xl font-bold text-navy">Open roles</h2>
        <div className="mt-6 space-y-4">
          {roles.map((role) => (
            <article key={role.title} className="flex flex-col gap-3 rounded-2xl border border-navy/10 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-2xl font-bold text-navy">{role.title}</h3>
                <p className="mt-1 text-sm font-bold text-sky">{role.place}</p>
                <p className="mt-2 max-w-xl text-sm leading-7 font-medium text-muted">{role.note}</p>
              </div>
              <Link href="/contact" className="text-sm font-bold text-amber underline decoration-amber/50 underline-offset-4">
                Write to us
              </Link>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
