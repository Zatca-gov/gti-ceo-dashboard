import Image from "next/image";
import Link from "next/link";
import { company, whatsAppHref } from "@/lib/site";
import { Icon } from "./Icons";
import { Logo } from "./Logo";

const industries = [
  "Energy",
  "Marine",
  "Civil",
  "Plants",
  "Ports",
  "Utilities",
  "Infrastructure",
  "Maintenance",
];

const solutions = [
  { href: "/services/inspection", label: "Inspection" },
  { href: "/services/iso", label: "Certification" },
  { href: "/services/calibration", label: "Calibration" },
  { href: "/services/testing", label: "Testing" },
  { href: "/services/training", label: "Training" },
  { href: "/services/certification", label: "Personal Certification" },
];

const importantLinks = [
  { href: "/about", label: "About Us" },
  { href: "/about/clients", label: "Our Clients" },
  { href: "/about/careers", label: "Careers" },
  { href: "/services", label: "Services" },
  { href: "/verification", label: "Certificates" },
  { href: "/contact", label: "Contact Us" },
];

const policyLinks = [
  { href: "/contact#complaints", label: "Complaints" },
  { href: "/verification", label: "Certificate verification" },
  { href: "/contact", label: "Duty desk" },
];

const footerBadges = [
  { src: "/images/badges/vision-2030.png", alt: "Vision 2030", width: 100, height: 100 },
  { src: "/images/badges/iso-14001-2015.png", alt: "ISO 14001:2015", width: 100, height: 100 },
  { src: "/images/badges/iso-45001-2018.png", alt: "ISO 45001:2018", width: 100, height: 100 },
  { src: "/images/badges/iso-9001-2015.png", alt: "ISO 9001:2015", width: 100, height: 100 },
] as const;

export function Footer() {
  return (
    <footer className="mt-16 w-full border-t border-sky/25 bg-gradient-to-b from-navy-deep via-navy to-navy text-white">
      <div className="border-b border-white/10 bg-navy-deep/80">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-8 sm:px-6 lg:px-8">
          <p className="text-xs font-bold tracking-[0.22em] text-amber uppercase">Gulf Technical Inspection</p>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6 sm:gap-y-2">
            <a
              href={whatsAppHref(company.phones[0])}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm font-semibold text-white transition hover:text-sky"
            >
              <Icon name="whatsapp" className="h-4 w-4 shrink-0 text-sky" />
              <span>{company.phones[0]}</span>
            </a>
            <a
              href={`mailto:${company.email}`}
              className="inline-flex max-w-full items-center gap-2 break-all text-sm font-semibold text-white transition hover:text-sky"
            >
              <Icon name="mail" className="h-4 w-4 shrink-0 text-sky" />
              <span>{company.email}</span>
            </a>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-14 lg:px-8">
        {/*
          Layout idea only (multi-column footer): Get in Touch, Industries,
          Our Solutions, Contact Us, Important Links, Policies — GTI copy/links only.
        */}
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div className="sm:col-span-2 xl:col-span-2">
            <h2 className="text-sm font-bold tracking-[0.18em] text-amber uppercase">Get in Touch</h2>
            <div className="mt-4 inline-block max-w-full rounded-xl bg-white p-3 shadow-sm ring-2 ring-sky/30">
              <Logo linked imageClassName="h-16 max-w-[14rem] sm:h-[4.5rem] sm:max-w-[16rem]" />
            </div>
            <p className="mt-5 max-w-md text-sm leading-7 font-medium text-white/85">{company.summary}</p>
          </div>

          <div>
            <h2 className="text-sm font-bold tracking-[0.18em] text-sky uppercase">Industries</h2>
            <ul className="mt-4 space-y-2">
              {industries.map((item) => (
                <li key={item}>
                  <Link href="/about/clients" className="text-sm font-medium text-white/80 transition hover:text-amber">
                    {item}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-bold tracking-[0.18em] text-sky uppercase">Our Solutions</h2>
            <ul className="mt-4 space-y-2">
              {solutions.map((item) => (
                <li key={`${item.href}-${item.label}`}>
                  <Link href={item.href} className="text-sm font-medium text-white/80 transition hover:text-amber">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-bold tracking-[0.18em] text-sky uppercase">Contact Us</h2>
            <ul className="mt-4 space-y-3 text-sm font-medium text-white/85">
              <li className="flex gap-3">
                <Icon name="pin" className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
                <span>
                  {company.offices}
                  <span className="mt-1 block text-white/70">{company.country}</span>
                </span>
              </li>
              {company.phones.map((phone) => (
                <li key={phone}>
                  <a
                    href={whatsAppHref(phone)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-3 transition hover:text-sky"
                  >
                    <Icon name="whatsapp" className="h-4 w-4 shrink-0 text-sky" />
                    {phone}
                  </a>
                </li>
              ))}
              <li>
                <a
                  href={`mailto:${company.email}`}
                  className="inline-flex max-w-full items-center gap-3 break-all transition hover:text-sky"
                >
                  <Icon name="mail" className="h-4 w-4 shrink-0 text-sky" />
                  {company.email}
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-8">
            <div>
              <h2 className="text-sm font-bold tracking-[0.18em] text-sky uppercase">Important Links</h2>
              <ul className="mt-4 space-y-2">
                {importantLinks.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="text-sm font-medium text-white/80 transition hover:text-amber">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-[0.18em] text-sky uppercase">Policies</h2>
              <ul className="mt-4 space-y-2">
                {policyLinks.map((item) => (
                  <li key={`${item.href}-${item.label}`}>
                    <Link href={item.href} className="text-sm font-medium text-white/80 transition hover:text-amber">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-6 border-t border-white/15 pt-6 lg:flex-row lg:items-end lg:justify-between">
          <p className="text-xs font-medium tracking-wide text-white/55">
            Copyright © 2026 Gulf Technical Inspection. All rights reserved.
          </p>
          <div className="flex max-w-full flex-wrap items-center justify-start gap-3 lg:justify-end">
            {footerBadges.map((badge) => (
              <div
                key={badge.src}
                className="rounded-lg bg-white/95 p-1.5 shadow-sm ring-1 ring-sky/25"
              >
                <Image
                  src={badge.src}
                  alt={badge.alt}
                  width={badge.width}
                  height={badge.height}
                  className="h-10 w-auto sm:h-11"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
