import Image from "next/image";

export function PageHero({
  title,
  kicker,
  image,
  imageAlt = "",
}: {
  title: string;
  kicker?: string;
  image?: string;
  imageAlt?: string;
}) {
  return (
    <section className="relative isolate min-h-[280px] overflow-hidden sm:min-h-[360px]">
      {image ? (
        <Image
          src={image}
          alt={imageAlt}
          fill
          priority
          className="drift object-cover brightness-[1.05] contrast-[1.04] saturate-[1.08]"
          sizes="100vw"
        />
      ) : (
        <div className="mesh absolute inset-0 bg-navy" />
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-navy-deep/72 via-navy/52 to-navy/28" />
      <div className="relative mx-auto flex min-h-[260px] max-w-7xl flex-col justify-end px-4 py-14 sm:min-h-[340px] sm:px-6 sm:py-16">
        <div className="max-w-3xl">
          {kicker ? (
            <p className="mb-3 text-xs font-bold tracking-[0.28em] text-sky uppercase">{kicker}</p>
          ) : null}
          <h1 className="text-4xl leading-tight font-extrabold tracking-tight text-white drop-shadow-sm sm:text-5xl lg:text-6xl">
            {title}
          </h1>
          <div className="mt-5 h-1.5 w-20 rounded-full bg-amber" />
        </div>
      </div>
    </section>
  );
}
