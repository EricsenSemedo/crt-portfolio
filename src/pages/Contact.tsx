import CRTActionLink from "../components/CRTActionLink";
import CRTButton from "../components/CRTButton";
import ScrambleHeading from "../components/ScrambleHeading";
import type { NavigateFunction } from "../types";

interface ContactProps {
  onNavigate?: NavigateFunction;
  /** Speaks to Roblox studios as well as employers and businesses. */
  forEveryone?: boolean;
  hideBack?: boolean;
}

export default function Contact({ onNavigate, forEveryone = false, hideBack = false }: ContactProps) {
  return (
    <div tabIndex={-1} className="crt-page bg-page-tint h-full w-full overflow-y-auto text-crt-text">
      <div className="crt-content-container flex min-h-full flex-col items-center justify-center gap-12 py-16">
        <section className="text-center">
          <ScrambleHeading className="font-display text-4xl font-bold tracking-wide text-crt-text md:text-5xl">Connect With Me</ScrambleHeading>
          <p data-enter="copy" className="mt-4 text-lg text-crt-text-secondary">{forEveryone ? "Hiring, or building a Roblox game? Message me on LinkedIn." : "Open to entry-level software and game development roles. Message me on LinkedIn."}</p>
          <p data-enter="copy" className="mt-2 text-lg text-crt-text-secondary">Run a business and need a website? I build those too.</p>
        </section>

        <section data-enter="copy" className="mx-auto w-full max-w-2xl">
          <div className="grid grid-cols-1 [&>a]:border-x-0 [&>a]:border-b-0 [&>a]:border-t-0 [&>a+*]:border-t [&>a+*]:border-crt-border-secondary">
            <CRTActionLink href="https://linkedin.com/in/ericsen-semedo" label="LinkedIn" description={forEveryone ? "Jobs and Roblox work" : "Professional network & experience"} primary icon={
              <svg className="h-8 w-8" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
              </svg>
            } />
            <CRTActionLink href="https://github.com/EricsenSemedo" label="GitHub" description="Projects, code & contributions" icon={
              <svg className="h-8 w-8" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
              </svg>
            } />
            <CRTActionLink href="#/websites?start" onNavigate={() => onNavigate?.("start-project")} label="Hire me for a website" description="Custom sites for local businesses" icon={
              <svg className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="4" width="18" height="13" rx="1.5" />
                <path strokeLinecap="round" d="M8 21h8M12 17v4M3 8h18" />
              </svg>
            } />
          </div>
        </section>

        {!hideBack && <footer data-enter="copy" className="flex justify-center" aria-label="Contact navigation">
          <CRTButton onClick={() => onNavigate?.("home")} variant="secondary">Back to Profile</CRTButton>
        </footer>}
      </div>
    </div>
  );
}
