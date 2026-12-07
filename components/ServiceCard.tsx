import Image from "next/image";
import Link from "next/link";
import { IconBadge, type IconName } from "@/components/Icons";

export function ServiceCard({
  href,
  label,
  copy,
  icon,
  image,
  alt,
  level = "h3",
  action = "Read more",
}: {
  href: string;
  label: string;
  copy: string;
  icon: IconName;
  image: string;
  alt: string;
  level?: "h2" | "h3";
  action?: string;
}) {
  const Title = level;

  return (
    <Link
      href={href}
      className="group flex flex-col overflow-hidden rounded-2xl border border-navy/10 bg-white shadow-[0_12px_36px_rgba(11,42,74,0.08)] transition hover:-translate-y-1 hover:shadow-[0_18px_44px_rgba(11,42,74,0.12)]"
    >
      <div className="relative h-44 overflow-hidden sm:h-48">
        <Image
          src={image}
          alt={alt}
          fill
          className="object-cover brightness-[1.05] contrast-[1.04] saturate-[1.08] transition duration-700 group-hover:scale-[1.04]"
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-navy/12 to-transparent" />
      </div>
      <div className="flex flex-1 flex-col p-6">
        <IconBadge name={icon} />
        <Title className="mt-5 text-2xl font-bold text-navy">{label}</Title>
        <p className="mt-3 flex-1 text-sm leading-7 font-medium text-muted">{copy}</p>
        <span className="mt-6 inline-flex w-fit rounded-lg bg-navy px-5 py-2.5 text-sm font-bold tracking-wide text-white transition group-hover:bg-navy-deep">
          {action}
        </span>
      </div>
    </Link>
  );
}
