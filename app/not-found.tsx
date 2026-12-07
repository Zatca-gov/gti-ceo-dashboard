import Link from "next/link";

export default function NotFound() {
  return (
    <section className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center px-6 text-center">
      <p className="text-xs font-bold tracking-[0.28em] text-sky uppercase">Missing page</p>
      <h1 className="mt-3 text-3xl font-extrabold text-navy sm:text-5xl">That page is not on the site.</h1>
      <Link href="/" className="mt-6 text-sm font-bold text-sky underline decoration-amber underline-offset-4">
        Back home
      </Link>
    </section>
  );
}
