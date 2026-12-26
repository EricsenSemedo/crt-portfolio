import { useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import ChannelFlip from "../components/ChannelFlip";
import CRTButton from "../components/CRTButton";
import { browseGroups, channelNumber } from "../data/browse";
import { useSpotlight, useTouchOnly } from "../hooks/useSpotlight";
import type { NavigateFunction, Project } from "../types";
import Clip from "./Clip";
import { fullMedia, pitches } from "./pitches";
import { playSound } from "./sound";
import { ringOrder } from "./turnDrum";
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

function LeadCaption({ project, ghost = false }: { project: Project; ghost?: boolean }) {
  return (
    <div className={"turn-lead__caption" + (ghost ? " is-ghost" : "")} aria-hidden={ghost || undefined}>
      <h3 data-enter={ghost ? undefined : "heading"}>{project.title}</h3>
      <p data-enter={ghost ? undefined : "copy"}>{pitches[project.id].what}</p>
      <p data-enter={ghost ? undefined : "copy"} className="proof-chip">{pitches[project.id].proof}</p>
    </div>
  );
}

/**
 * The turning title and the page under it are one ring: the section at the marker is the one on top,
 * and the others follow in the order the drum turns. Each is one big picture and a row of others.
 */
export default function TurnPage({ covered, onOpen, onNavigate, corner, cornerEnd, children }: TurnPageProps) {
  const reduceMotion = useReducedMotion();
  const pageRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLElement>(null);
  const sectionRefs = useRef<(HTMLElement | null)[]>([]);
  const jumpTimer = useRef(0);
  const [current, setCurrent] = useState(0);
  // The section on top, and how often each has been switched to, which is what plays its channel change.
  const [ring, setRing] = useState({ first: 0, switches: sections.map(() => 0) });
  const { first } = ring;
  const [said, setSaid] = useState({ text: "", count: 0 });
  const [untouched, setUntouched] = useState(true);
  const [stuck, setStuck] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  // Opening a project counts as taking over too.
  if (covered && untouched) setUntouched(false);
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
    let next = first;
    ringOrder(sections.length, first).forEach((index) => {
      const section = sectionRefs.current[index];
      if (section && section.getBoundingClientRect().top <= line) next = index;
    });
    setCurrent(next);
  }, [first]);

  // The first touch, key, focus, scroll or move of the mouse stops the idle roll for good.
  useEffect(() => {
    const page = pageRef.current;
    if (!page || !untouched) return;
    let start: { x: number; y: number } | null = null;
    function stop() {
      setUntouched(false);
    }
    // The page itself is given focus when it opens; that is nobody's doing.
    function handleFocus(event: FocusEvent) {
      if (event.target !== page) stop();
    }
    // Browsers also send a move when the page changes under a mouse that is lying still.
    function handleMove(event: PointerEvent) {
      start ??= { x: event.clientX, y: event.clientY };
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 3) stop();
    }
    page.addEventListener("pointerdown", stop);
    page.addEventListener("pointermove", handleMove);
    page.addEventListener("wheel", stop, { passive: true });
    page.addEventListener("keydown", stop);
    page.addEventListener("focusin", handleFocus);
    return () => {
      page.removeEventListener("pointerdown", stop);
      page.removeEventListener("pointermove", handleMove);
      page.removeEventListener("wheel", stop);
      page.removeEventListener("keydown", stop);
      page.removeEventListener("focusin", handleFocus);
    };
  }, [untouched]);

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

  /** Changes the channel at the top of the page: this section comes first and the ring follows from it. */
  function show(index: number) {
    setCurrent(index);
    setRing((was) => (was.first === index ? was : {
      first: index,
      switches: was.switches.map((count, place) => (place === index ? count + 1 : count)),
    }));
  }

  function pick(index: number) {
    const page = pageRef.current;
    const head = headRef.current;
    const section = sectionRefs.current[index];
    if (!page || !head || !section) return;
    setUntouched(false);
    setSaid((was) => ({ text: sections[index].title, count: was.count + 1 }));
    if (!stuck && !jumpTimer.current) {
      if (index !== first) playSound("static");
      show(index);
      return;
    }
    setCurrent(index);
    // The top section starts under the title at its full size.
    const bar = head.offsetHeight + parseFloat(getComputedStyle(head).top);
    const top = index === first ? 0 : page.scrollTop + section.getBoundingClientRect().top - page.getBoundingClientRect().top - bar;
    window.clearTimeout(jumpTimer.current);
    jumpTimer.current = window.setTimeout(() => {
      jumpTimer.current = 0;
      follow();
    }, JUMP_MS);
    page.scrollTo({ top, behavior: reduceMotion ? "auto" : "smooth" });
  }

  return (
    <div ref={pageRef} tabIndex={-1} className="crt-page turn-page bg-page-tint h-full w-full overflow-y-auto text-crt-text">
      <div className="turn">
        <h1 className="sr-only">Projects</h1>
        <p className="sr-only" role="status">{said.text && <span key={said.count}>{said.text}</span>}</p>
        <TurnTitle
          headRef={headRef}
          sections={sections}
          current={current}
          idle={untouched && !reduceMotion}
          paused={covered}
          stuck={stuck}
          onPick={pick}
          onRoll={show}
          corner={corner}
          cornerEnd={cornerEnd}
        />
        {ringOrder(sections.length, first).map((index, place) => {
          const section = sections[index];
          return (
            <section key={section.id} ref={(element) => { sectionRefs.current[index] = element; }} className="turn-section" aria-labelledby={`turn-${section.id}`}>
              <h2 id={`turn-${section.id}`} className="sr-only">{section.title}</h2>
              <div ref={register(section.lead.id)} className="turn-lead">
                <button type="button" className="turn-screen turn-lead__screen" onClick={(event) => onOpen(section.lead, event.currentTarget)} aria-label={`See ${section.lead.title}`}>
                  <Clip
                    media={fullMedia(section.lead)}
                    label=""
                    active={!covered}
                    whenVisible
                    preload={place === 1}
                    lazy={place > 1}
                    className={"absolute inset-0" + (section.lead.id === "toonsync" ? " turn-drift" : "")}
                    position={section.lead.id === "physics-grab" ? "object-center" : "object-top"}
                  />
                  {!reduceMotion && (
                    <ChannelFlip flipKey={String(ring.switches[index])} number={channelNumber(section.lead)} title={section.lead.title} osdClassName="turn-lead__osd" />
                  )}
                </button>
                {/* The other names lie under this one unseen, so every section keeps the tallest one's height. */}
                <div className="turn-lead__words">
                  <LeadCaption project={section.lead} />
                  {sections.filter((other) => other !== section).map((other) => <LeadCaption key={other.id} project={other.lead} ghost />)}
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
                        <Clip media={fullMedia(project)} label="" lazy active={!covered && activeId === project.id} className="absolute inset-0" />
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
          );
        })}
        <div className="turn-ending">{children}</div>
      </div>
    </div>
  );
}
