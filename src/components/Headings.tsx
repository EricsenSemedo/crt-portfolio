import type { HTMLAttributes } from "react";
import ScrambleHeading from "./ScrambleHeading";

interface PageTitleProps extends HTMLAttributes<HTMLHeadingElement> {
  children: string;
  delay?: number;
}

/** The one title at the top of a page. */
export function PageTitle({ className = "", ...props }: PageTitleProps) {
  return <ScrambleHeading {...props} className={"font-display text-3xl font-bold leading-tight tracking-wide text-crt-text md:text-5xl " + className} />;
}

/** The title of a section inside a page. */
export function SectionTitle({ className = "", children, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h2 data-enter="heading" {...props} className={"font-display text-2xl font-bold tracking-wide text-crt-text " + className}>{children}</h2>;
}
