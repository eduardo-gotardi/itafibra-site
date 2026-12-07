import Image from "next/image";
import Link from "next/link";

import { cn } from "@/lib/utils";

import logo from "../../../public/brand/itafibra-logo.png";

/** Logotipo oficial (PNG transparente). O wordmark cinza exige fundo claro. */
export function Logo({ className, priority }: { className?: string; priority?: boolean }) {
  return (
    <Link href="/" aria-label="ITAFIBRA — página inicial" className={cn("inline-flex shrink-0", className)}>
      <Image src={logo} alt="ITAFIBRA" priority={priority} className="h-full w-auto" sizes="160px" />
    </Link>
  );
}
