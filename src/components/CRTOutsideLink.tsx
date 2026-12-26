interface CRTOutsideLinkProps {
  href: string;
  label: string;
  className?: string;
}

/** The outlined button for a link that leaves the site. It opens a new tab and fills in on hover. */
export default function CRTOutsideLink({ href, label, className = "" }: CRTOutsideLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={"crt-action-shell crt-outline inline-flex min-h-11 items-center gap-2 px-4 py-2 font-mono transition-colors hover:bg-crt-text hover:text-crt-on-accent " + className}
    >
      {label} <span aria-hidden="true">↗</span>
    </a>
  );
}
