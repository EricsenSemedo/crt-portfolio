import CRTButton from "../components/CRTButton";
import type { NavigateFunction } from "../types";
import type { NextStep } from "./pitches";

export const LINKEDIN_URL = "https://linkedin.com/in/ericsen-semedo";

const STEPS: Record<NextStep, { title: string; text: string }> = {
  website: { title: "Need a website?", text: "Tell me about your business and I'll get back to you." },
  roblox: { title: "Building a Roblox game?", text: "I take on Roblox work. Tell me what you're making." },
  hiring: { title: "Hiring a developer?", text: "I'm open to entry-level software and game roles." },
};

const LINK_CLASS = "crt-action-shell inline-flex min-h-12 items-center gap-2 border border-crt-accent bg-crt-accent px-6 py-3 font-mono font-medium text-crt-on-accent transition-colors hover:bg-crt-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-crt-text";

/** The one thing to do next, and only one, at the end of a page. */
export default function NextStepCard({ step, onNavigate, className = "" }: { step: NextStep; onNavigate?: NavigateFunction; className?: string }) {
  const { title, text } = STEPS[step];
  return (
    <section data-enter="copy" className={"flex flex-wrap items-center justify-between gap-x-10 gap-y-5 " + className}>
      <div>
        <h2 className="font-display text-2xl font-bold tracking-wide text-crt-text sm:text-3xl">{title}</h2>
        <p className="mt-2 text-lg text-crt-text-secondary">{text}</p>
      </div>
      {step === "website" ? (
        <CRTButton size="lg" className="min-h-12" onClick={() => onNavigate?.("start-project")}>Hire me for a website</CRTButton>
      ) : (
        <a href={LINKEDIN_URL} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
          <span className="crt-action-content">Message me on LinkedIn</span> <span aria-hidden="true">↗</span>
        </a>
      )}
    </section>
  );
}
