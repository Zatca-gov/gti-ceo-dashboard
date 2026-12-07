"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";

// Public site chrome (header/footer). Dashboard and public /verify pages
// render bare — the dashboard has its own sidebar shell, and /verify keeps
// the plain look it had on the standalone dashboard.
export function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "";
  const bare =
    pathname === "/dashboard" ||
    pathname.startsWith("/dashboard/") ||
    pathname === "/verify" ||
    pathname.startsWith("/verify/");
  if (bare) return <>{children}</>;
  return (
    <>
      <Header />
      <main id="main" className="flex-1">
        {children}
      </main>
      <Footer />
    </>
  );
}
