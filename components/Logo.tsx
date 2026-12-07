import Image from "next/image";
import Link from "next/link";

/** Confirmed present in the repo; no newer v2 file exists. */
export const GTI_LOGO_SRC = "/images/GTI-Logo-Horizontal.png";

type LogoProps = {
  className?: string;
  imageClassName?: string;
  priority?: boolean;
  linked?: boolean;
};

export function Logo({
  className = "",
  imageClassName = "",
  priority = false,
  linked = true,
}: LogoProps) {
  const image = (
    <Image
      src={GTI_LOGO_SRC}
      alt="Gulf Technical Inspection"
      width={1656}
      height={636}
      priority={priority}
      className={`h-12 w-auto max-w-[min(100%,12rem)] shrink-0 object-contain object-left sm:h-14 sm:max-w-[15rem] lg:h-[4.25rem] lg:max-w-[18rem] ${imageClassName}`}
    />
  );

  if (!linked) {
    return <div className={`flex min-w-0 items-center ${className}`}>{image}</div>;
  }

  return (
    <Link href="/" className={`flex min-w-0 items-center ${className}`} aria-label="Gulf Technical Inspection home">
      {image}
    </Link>
  );
}
