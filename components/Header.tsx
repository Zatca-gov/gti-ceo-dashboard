"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { aboutLinks, company, mainNav, serviceLinks, verificationNav, whatsAppHref } from "@/lib/site";
import { Icon } from "./Icons";
import { Logo } from "./Logo";

function isCurrent(pathname: string, href: string) {
  const path = href.split("#")[0];
  if (path === "/") return pathname === "/";
  return pathname === path || pathname.startsWith(`${path}/`);
}

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const closeMenu = () => setOpen(false);

  const linkClass = (href: string) =>
    `text-[13px] font-semibold tracking-wide transition whitespace-nowrap ${
      isCurrent(pathname, href) ? "text-sky" : "text-navy/80 hover:text-navy"
    }`;

  return (
    <header className="sticky top-0 z-40">
      <div className="bg-navy text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5 text-sm sm:px-6">
          <a
            href={whatsAppHref(company.phones[0])}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 font-medium text-white/95 transition hover:text-sky"
          >
            <Icon name="whatsapp" className="h-3.5 w-3.5 text-sky" />
            {company.phones[0]}
          </a>
          <a
            href={`mailto:${company.email}`}
            className="inline-flex max-w-full items-center gap-2 break-all font-medium text-white/95 transition hover:text-sky"
          >
            <Icon name="mail" className="h-3.5 w-3.5 shrink-0 text-sky" />
            {company.email}
          </a>
        </div>
      </div>

      <div className="border-b border-navy/10 bg-white/95 shadow-[0_8px_30px_rgba(11,42,74,0.06)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-3.5">
          <Logo priority className="min-w-0 flex-1" />
          <nav className="hidden items-center gap-5 xl:flex" aria-label="Main">
            {mainNav.map((item) => (
              <Link key={item.href} href={item.href} className={linkClass(item.href)}>
                {item.label}
              </Link>
            ))}
          </nav>
          {/* Verification: standalone button at the far right side of the header, separate from the menu links. */}
          <div className="ml-auto hidden items-center gap-3 xl:flex">
            <span className="h-6 w-px bg-navy/15" aria-hidden="true" />
            <Link
              href={verificationNav.href}
              className="inline-flex items-center gap-2 rounded-lg bg-amber px-5 py-2.5 text-[13px] font-bold tracking-wide whitespace-nowrap text-navy-deep shadow-md shadow-amber/30 transition hover:bg-[#f0a048]"
            >
              <Icon name="shield" className="h-4 w-4 shrink-0" />
              {verificationNav.label}
            </Link>
          </div>
          <button
            type="button"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-navy/15 bg-sky-soft text-navy transition hover:bg-white xl:hidden"
            aria-expanded={open}
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((value) => !value)}
          >
            <span className="text-lg leading-none">{open ? "×" : "☰"}</span>
          </button>
        </div>

        {open ? (
          <nav
            className="menu-panel max-h-[calc(100dvh-9.5rem)] overflow-y-auto overscroll-contain border-t border-navy/10 bg-white px-4 py-4 sm:px-6 xl:hidden"
            aria-label="Mobile"
          >
            <div className="mx-auto flex max-w-7xl flex-col gap-1 pb-2">
              {/* Verification: clear standalone button at the top of the mobile menu, not buried among links. */}
              <Link
                href={verificationNav.href}
                onClick={closeMenu}
                className="mb-2 inline-flex items-center justify-center gap-2 rounded-lg bg-amber px-4 py-3 text-sm font-bold text-navy-deep shadow-md shadow-amber/30 transition hover:bg-[#f0a048]"
              >
                <Icon name="shield" className="h-4 w-4 shrink-0" />
                {verificationNav.label}
              </Link>
              <span className="mb-2 h-px bg-navy/10" aria-hidden="true" />
              {mainNav.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={closeMenu}
                  className="rounded-lg px-3 py-3 text-sm font-semibold text-navy hover:bg-sky-soft"
                >
                  {item.label}
                </Link>
              ))}
              <p className="mt-4 px-3 text-[11px] font-bold tracking-[0.22em] text-muted uppercase">About</p>
              {aboutLinks.map((item) => (
                <Link key={item.href} href={item.href} onClick={closeMenu} className="rounded-lg px-3 py-3 text-sm font-medium text-navy/80 hover:bg-sky-soft">
                  {item.label}
                </Link>
              ))}
              <p className="mt-3 px-3 text-[11px] font-bold tracking-[0.22em] text-muted uppercase">All services</p>
              {serviceLinks.map((item) => (
                <Link key={item.href} href={item.href} onClick={closeMenu} className="rounded-lg px-3 py-3 text-sm font-medium text-navy/80 hover:bg-sky-soft">
                  {item.label}
                </Link>
              ))}
            </div>
          </nav>
        ) : null}
      </div>
    </header>
  );
}
