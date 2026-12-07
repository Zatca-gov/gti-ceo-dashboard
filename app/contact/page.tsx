import type { Metadata } from "next";
import Image from "next/image";
import { ContactForm } from "@/components/ContactForm";
import { Icon } from "@/components/Icons";
import { PageHero } from "@/components/PageHero";
import { company, whatsAppHref } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact Us",
  description: "Call Gulf Technical Inspection or send a note to the duty desk.",
};

export default function ContactPage() {
  return (
    <>
      <PageHero
        title="Contact Us"
        image="/images/contact-desk.jpg"
        imageAlt="Hands holding a phone at a bright desk"
      />
      <p className="mx-auto max-w-3xl px-4 py-10 text-center text-base leading-8 font-medium text-navy sm:px-6 sm:py-12 sm:text-lg">
        Need a surveyor on site today? Call the duty desk at{" "}
        <a
          href={whatsAppHref(company.phones[0])}
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold text-sky"
        >
          {company.phones[0]}
        </a>{" "}
        and we will connect you with the nearest office.
      </p>
      <section className="mx-auto grid max-w-7xl gap-4 overflow-hidden px-4 pb-8 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:gap-0">
        <div className="rounded-2xl border border-navy/10 bg-white p-5 shadow-sm sm:rounded-r-none sm:p-12">
          <h2 className="text-3xl font-bold tracking-tight text-navy">We would like to hear from you</h2>
          <p className="mt-3 max-w-md text-sm leading-7 font-medium text-muted">
            Call, or send a note through the form. A coordinator replies on the same working day.
          </p>
          <div className="mt-8">
            <ContactForm />
          </div>
        </div>
        <aside className="rounded-2xl border border-navy/10 bg-sky-soft p-5 shadow-sm sm:rounded-l-none sm:border-l-0 sm:p-12">
          <div className="relative mb-8 h-44 overflow-hidden rounded-xl">
            <Image
              src="/images/training.jpg"
              alt="Inspectors available to advise from the duty desk"
              fill
              className="object-cover"
              sizes="400px"
            />
          </div>
          <h2 className="text-3xl font-bold tracking-tight text-navy">Our office address</h2>
          <span className="mt-4 block h-1.5 w-14 rounded-full bg-amber" />
          <h3 className="mt-8 flex items-center gap-2 text-lg font-bold text-navy">
            <Icon name="pin" className="h-4 w-4 text-sky" />
            Saudi Arabia office
          </h3>
          <p className="mt-3 text-sm leading-7 font-medium text-muted">{company.offices}</p>
          <p className="mt-2 text-sm font-medium text-muted">{company.country}</p>
          <h3 className="mt-8 flex items-center gap-2 text-lg font-bold text-navy">
            <Icon name="mail" className="h-4 w-4 text-sky" />
            Talk to us
          </h3>
          <p className="mt-3 text-sm font-medium text-muted">
            <a href={`mailto:${company.email}`} className="break-all font-semibold text-sky">
              {company.email}
            </a>
          </p>
          <ul className="mt-4 space-y-2">
            {company.phones.map((phone) => (
              <li key={phone}>
                <a
                  href={whatsAppHref(phone)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-navy transition hover:text-sky"
                >
                  <Icon name="whatsapp" className="h-4 w-4 text-sky" />
                  {phone}
                </a>
              </li>
            ))}
          </ul>
        </aside>
      </section>

      <section id="complaints" className="scroll-mt-36 border-t border-navy/10 bg-mist">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-2">
          <div className="relative h-64 overflow-hidden rounded-2xl sm:h-80">
            <Image
              src="/images/iso.jpg"
              alt="GTI team reviewing a report related to a client concern"
              fill
              className="object-cover"
              sizes="(min-width: 1024px) 50vw, 100vw"
            />
          </div>
          <div>
            <p className="text-xs font-bold tracking-[0.28em] text-amber uppercase">Complaints</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-navy sm:text-4xl">Raise a complaint with the duty desk</h2>
            <p className="mt-4 text-base leading-8 font-medium text-muted">
              Complaints, feedback, and ordinary questions all come to the same desk. Tell us what happened, which site or certificate is involved, and how we can reach you.
            </p>
            <p className="mt-3 text-base leading-8 font-medium text-muted">
              Call{" "}
              <a
                href={whatsAppHref(company.phones[0])}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-sky"
              >
                {company.phones[0]}
              </a>{" "}
              or email{" "}
              <a href={`mailto:${company.email}`} className="font-bold text-sky">
                {company.email}
              </a>
              . A coordinator replies on the same working day.
            </p>
            <a
              href={`mailto:${company.email}?subject=Complaint`}
              className="mt-7 inline-flex rounded-lg bg-navy px-6 py-3 text-sm font-bold text-white transition hover:bg-navy-deep"
            >
              Email a complaint
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
