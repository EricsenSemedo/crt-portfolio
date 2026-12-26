import { useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import CRTButton from "../components/CRTButton";
import { browseGroups } from "../data/browse";
import { useSpotlight, useTouchOnly } from "../hooks/useSpotlight";
import type { NavigateFunction, Project } from "../types";
import Clip from "./Clip";
import { fullMedia, pitches } from "./pitches";
import TurnTitle, { type TurnSection } from "./TurnTitle";

interface TurnPageProps {
  covered: boolean;
  onOpen: (project: Project, screen: Element | null) => void;
  onNavigate?: NavigateFunction;
  corner?: ReactNode;
  cornerEnd?: ReactNode;
  children?: ReactNode;
}

interface Section extends TurnSection {
  lead: Project;
  rest: Project[];
}

const LABELS: Record<string, string> = {
  "software-and-ai": "SOFTWARE",
  "game-development": "GAMES",
  "client-websites": "WEBSITES",
};
// Left off on a phone, where the word has to fit between the keys.
const TAILS: Record<string, string> = { "software-and-ai": " & AI" };
// Each section opens on its strongest footage.
const LEADS: Record<string, string> = {
  "software-and-ai": "toonsync",
  "game-development": "physics-grab",
  "client-websites": "edgewood-remodeling",
};

const sections: Section[] = browseGroups.map((group) => {
  const lead = group.projects.find((project) => project.id === LEADS[group.id]) ?? group.projects[0];
  const rest = group.projects.filter((project) => project !== lead);
  return {
    id: group.id,
    label: LABELS[group.id] ?? group.title.toUpperCase(),
    tail: TAILS[group.id],
    title: group.title,
    lead,
    // A project with no footage goes last.
    rest: [...rest.filter((project) => fullMedia(project)), ...rest.filter((project) => !fullMedia(project))],
  };
});

// If a smooth scroll is cut short, the drum follows the page again after this long.
const JUMP_MS = 1600;

/** The turning title picks the section; under it each section is one big picture and a row of others. */
export default function TurnPage({ covered, onOpen, onNavigate, corner, cornerEnd, children }: TurnPageProps) {
  const reduceMotion = useReducedMotion();
  const pageRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLElement>(null);
  const sectionRefs = useRef<(HTMLElement | null)[]>([]);
  const jumpTimer = useRef(0);
  const [current, setCurrent] = useState(0);
  const [untouched, setUntouched] = useState(true);
  const [stuck, setStuck] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const touchOnly = useTouchOnly();
  // The big pictures count too, so a card never plays while one of them has the middle of the screen.
  const { spotlightId, register } = useSpotlight(touchOnly);
  const activeId = touchOnly ? spotlightId : hoveredId;

  /** Shrinks the title with the scroll, and turns it to the section on screen. */
  const follow = useCallback(() => {
    const page = pageRef.current;
    const head = headRef.current;
    if (!page || !head) return;
    // The title sticks once only its short height is left, so its negative top is the distance it shrinks over.
    const shrink = -parseFloat(getComputedStyle(head).top);
    const part = shrink > 0 ? Math.min(1, Math.max(0, page.scrollTop / shrink)) : 0;
    head.style.setProperty("--p", part.toFixed(4));
    // Changes over while the title is still moving. The gap between the two keeps it from flickering.
    setStuck((was) => part > (was ? 0.4 : 0.6));
    if (page.scrollTop > 4) setUntouched(false);
    if (jumpTimer.current) return;
    const line = page.getBoundingClientRect().top + page.clientHeight * 0.4;
    let next = 0;
    sectionRefs.current.forEach((section, index) => {
      if (section && section.getBoundingClientRect().top <= line) next = index;
    });
    setCurrent(next);
  }, []);

  useEffect(() => {
    const page = pageRef.current;
    if (!page) return;
    let frame = 0;
    function schedule() {
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        follow();
      });
    }
    // Someone scrolling by hand takes over from a jump.
    function takeOver() {
      window.clearTimeout(jumpTimer.current);
      jumpTimer.current = 0;
    }
    follow();
    page.addEventListener("scroll", schedule, { passive: true });
    page.addEventListener("wheel", takeOver, { passive: true });
    page.addEventListener("touchmove", takeOver, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(jumpTimer.current);
      jumpTimer.current = 0;
      page.removeEventListener("scroll", schedule);
      page.removeEventListener("wheel", takeOver);
      page.removeEventListener("touchmove", takeOver);
      window.removeEventListener("resize", schedule);
    };
  }, [follow]);

  function pick(index: number) {
    const page = pageRef.current;
    const head = headRef.current;
    const section = sectionRefs.current[index];
    if (!page || !head || !section) return;
    setUntouched(false);
    setCurrent(index);
    // The first section starts under the title at its full size.
    const stuck = head.offsetHeight + parseFloat(getComputedStyle(head).top);
    const top = index === 0 ? 0 : page.scrollTop + section.getBoundingClientRect().top - page.getBoundingClientRect().top - stuck;
    window.clearTimeout(jumpTimer.current);
    jumpTimer.current = window.setTimeout(() => {
      jumpTimer.current = 0;
      follow();
    }, JUMP_MS);
    page.scrollTo({ top, behavior: reduceMotion ? "auto" : "smooth" });
  }

  return (
    <div ref={pageRef} tabIndex={-1} className="crt-page bg-page-tint h-full w-full overflow-y-auto text-crt-text">
      <div className="turn">
        <h1 className="sr-only">Projects</h1>
        <TurnTitle
          headRef={headRef}
          sections={sections}
          current={current}
          idle={untouched}
          paused={covered}
          stuck={stuck}
          onPick={pick}
          corner={corner}
          cornerEnd={cornerEnd}
        />
        {sections.map((section, index) => (
          <section key={section.id} ref={(element) => { sectionRefs.current[index] = element; }} className="turn-section" aria-labelledby={`turn-${section.id}`}>
            <h2 id={`turn-${section.id}`} className="sr-only">{section.title}</h2>
            <div ref={register(section.lead.id)} className="turn-lead">
              <button type="button" className="turn-screen turn-lead__screen" onClick={(event) => onOpen(section.lead, event.currentTarget)} aria-label={`See ${section.lead.title}`}>
                <Clip
                  media={fullMedia(section.lead)}
                  label=""
                  active={!covered}
                  whenVisible
                  className="absolute inset-0"
                  position={section.lead.id === "physics-grab" ? "object-center" : "object-top"}
                />
              </button>
              <div className="turn-lead__caption">
                <h3 data-enter="heading">{section.lead.title}</h3>
                <p data-enter="copy">{pitches[section.lead.id].what}</p>
                <p data-enter="copy" className="proof-chip">{pitches[section.lead.id].proof}</p>
              </div>
            </div>
            <ul className="turn-row">
              {section.rest.map((project) => (
                <li key={project.id} ref={register(project.id)} data-enter="media">
                  <button
                    type="button"
                    className={"turn-card" + (activeId === project.id ? " is-active" : "")}
                    onClick={(event) => onOpen(project, event.currentTarget.querySelector(".turn-screen"))}
                    onPointerEnter={() => setHoveredId(project.id)}
                    onPointerLeave={() => setHoveredId((id) => (id === project.id ? null : id))}
                    onFocus={() => setHoveredId(project.id)}
                    onBlur={() => setHoveredId((id) => (id === project.id ? null : id))}
                  >
                    <span className="turn-screen">
                      <Clip media={fullMedia(project)} label="" active={!covered && activeId === project.id} className="absolute inset-0" />
                    </span>
                    <span className="turn-card__name">{project.title}</span>
                  </button>
                </li>
              ))}
            </ul>
            {section.id === "client-websites" && (
              <CRTButton size="lg" className="turn-section__action min-h-12" onClick={() => onNavigate?.("start-project")}>Hire me for a website</CRTButton>
            )}
          </section>
        ))}
        <div className="turn-ending">{children}</div>
      </div>
    </div>
  );
}
