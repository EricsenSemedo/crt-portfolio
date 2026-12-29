import { useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { browseGroups, channelNumber, projectScreen, type BrowseGroup } from "../../data/browse";
import { useSpotlight, useTouchOnly } from "../../hooks/useSpotlight";
import type { Project } from "../../types";
import { scrollBehavior } from "../../utils/scrollBehavior";
import { ringOrder } from "../../utils/titleDrum";
import ChannelFlip from "../ChannelFlip";
import CRTButton from "../CRTButton";
import ProjectScreen from "./ProjectScreen";
import "./ProjectSections.css";
import RollingTitle from "./RollingTitle";

interface ProjectSectionsProps {
  /** False once the address has left Projects, while the page is still switching off. */
  onAir: boolean;
  /** The section named in the address, if there is one. */
  section: string | null;
  /** True when the visitor's link, Back or Forward put it there, rather than this page. */
  sectionLinked: boolean;
  /** Keeps the address on the section being read. */
  onSection: (id: string) => void;
  /** The project page lying over this one. */
  openedProject: Project | null;
  /** Gets the picture too, so it can be carried into the project page. */
  onOpen: (project: Project, screen: Element | null) => void;
  /** Opens the Websites form. */
  onHire?: () => void;
  onClose?: () => void;
  children?: ReactNode;
}

const sections = browseGroups.map((group) => {
  const rest = group.projects.filter((project) => project !== group.lead.project);
  return {
    ...group,
    // A project with no footage goes last.
    rest: [...rest.filter((project) => projectScreen(project)), ...rest.filter((project) => !projectScreen(project))],
  };
});

// If a smooth scroll is cut short, the title follows the page again after this long.
const JUMP_MS = 1600;

function startingSection(section: string | null, openedProject: Project | null) {
  const index = sections.findIndex((group) => (section ? group.id === section : openedProject && group.projects.includes(openedProject)));
  return Math.max(0, index);
}

function LeadCaption({ lead, ghost = false }: { lead: BrowseGroup["lead"]; ghost?: boolean }) {
  return (
    <div className={"project-lead__caption" + (ghost ? " is-ghost" : "")} aria-hidden={ghost || undefined}>
      <h3 data-enter={ghost ? undefined : "heading"}>{lead.project.title}</h3>
      <p data-enter={ghost ? undefined : "copy"}>{lead.line}</p>
      <p data-enter={ghost ? undefined : "copy"} className="proof-chip">{lead.proof}</p>
    </div>
  );
}

/**
 * The rolling title and the page under it are one ring: the section at the marker is the one on top,
 * and the others follow in the order the title turns. Each is one big picture and a row of others.
 */
export default function ProjectSections({ onAir, section, sectionLinked, onSection, openedProject, onOpen, onHire, onClose, children }: ProjectSectionsProps) {
  const reduceMotion = useReducedMotion();
  const covered = openedProject !== null;
  const pageRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLElement>(null);
  const sectionRefs = useRef<(HTMLElement | null)[]>([]);
  const jumpTimer = useRef(0);
  // The section on top, and how often each has been switched to, which is what plays its channel change.
  const [ring, setRing] = useState(() => ({ first: startingSection(section, openedProject), switches: sections.map(() => 0) }));
  const { first } = ring;
  const [current, setCurrent] = useState(first);
  // A page opened on a link stays on what was linked.
  const [untouched, setUntouched] = useState(section === null && !covered);
  const [stuck, setStuck] = useState(false);
  const [said, setSaid] = useState({ text: "", count: 0 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [linked, setLinked] = useState({ section, arrivals: 0 });
  const touchOnly = useTouchOnly();
  // The big pictures count too, so a card never plays while one of them has the middle of the screen.
  const { spotlightId, register } = useSpotlight(touchOnly);
  const activeId = touchOnly ? spotlightId : hoveredId;
  // One clip at a time: a card that plays takes over from the big picture.
  const cardPlaying = activeId !== null && !sections.some((group) => group.lead.project.id === activeId);

  /** Changes the channel at the top of the page: this section comes first and the ring follows from it. */
  function show(index: number) {
    setCurrent(index);
    setRing((was) => (was.first === index ? was : {
      first: index,
      switches: was.switches.map((count, place) => (place === index ? count + 1 : count)),
    }));
  }

  // Opening a project counts as taking over from the idle roll.
  if (covered && untouched) setUntouched(false);
  // A new link, Back or Forward to another section puts that section on top.
  if (onAir && !covered && linked.section !== section) {
    const arrived = sectionLinked && startingSection(section, null) !== current;
    setLinked({ section, arrivals: linked.arrivals + (arrived ? 1 : 0) });
    if (arrived) {
      setUntouched(false);
      show(startingSection(section, null));
    }
  }

  useLayoutEffect(() => {
    if (!linked.arrivals || !pageRef.current) return;
    window.clearTimeout(jumpTimer.current);
    jumpTimer.current = 0;
    pageRef.current.scrollTop = 0;
  }, [linked.arrivals]);

  useEffect(() => {
    if (onAir && !covered && !untouched && startingSection(section, null) !== current) onSection(sections[current].id);
  }, [covered, current, onAir, onSection, section, untouched]);

  /** Shrinks the title with the scroll, and turns it to the section on screen. */
  const follow = useCallback(() => {
    const page = pageRef.current;
    const head = headRef.current;
    if (!page?.clientHeight || !head) return;
    // The title sticks once only its short height is left, so its negative top is the distance it shrinks over.
    const shrink = -parseFloat(getComputedStyle(head).top);
    const part = shrink > 0 ? Math.min(1, Math.max(0, page.scrollTop / shrink)) : 0;
    head.style.setProperty("--p", part.toFixed(4));
    // Changes over while the title is still moving. The gap between the two keeps it from flickering.
    setStuck((was) => part > (was ? 0.4 : 0.6));
    if (page.scrollTop > 4) setUntouched(false);
    if (jumpTimer.current) return;
    // Measured in the page's own layout: while it switches on it is squashed almost flat, so places on
    // screen would put every section above the line. The one on top starts right under the title.
    const line = page.scrollTop + page.clientHeight * 0.4 - head.offsetHeight;
    const top = sectionRefs.current[first]?.offsetTop ?? 0;
    let next = first;
    ringOrder(sections.length, first).forEach((index) => {
      const element = sectionRefs.current[index];
      if (element && element.offsetTop - top <= line) next = index;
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
      takeOver();
      page.removeEventListener("scroll", schedule);
      page.removeEventListener("wheel", takeOver);
      page.removeEventListener("touchmove", takeOver);
      window.removeEventListener("resize", schedule);
    };
  }, [follow]);

  /** At the top a pick changes the channel in place; further down it scrolls to the section. */
  function pick(index: number) {
    const page = pageRef.current;
    const head = headRef.current;
    const element = sectionRefs.current[index];
    if (!page || !head || !element) return;
    setUntouched(false);
    setSaid((was) => ({ text: sections[index].title, count: was.count + 1 }));
    if (!stuck && !jumpTimer.current) {
      show(index);
      return;
    }
    setCurrent(index);
    // The top section starts under the title at its full size.
    const bar = head.offsetHeight + parseFloat(getComputedStyle(head).top);
    const top = index === first ? 0 : page.scrollTop + element.getBoundingClientRect().top - page.getBoundingClientRect().top - bar;
    window.clearTimeout(jumpTimer.current);
    jumpTimer.current = window.setTimeout(() => {
      jumpTimer.current = 0;
      follow();
    }, JUMP_MS);
    page.scrollTo({ top, behavior: scrollBehavior() });
  }

  return (
    <div ref={pageRef} tabIndex={-1} className="crt-page projects-page bg-page-tint h-full w-full overflow-y-auto text-crt-text">
      <div className="projects">
        <h1 className="sr-only">Projects</h1>
        <p className="sr-only" role="status">{said.text && <span key={said.count}>{said.text}</span>}</p>
        <RollingTitle
          headRef={headRef}
          sections={sections}
          current={current}
          idle={untouched && !reduceMotion}
          paused={covered}
          stuck={stuck}
          onPick={pick}
          onRoll={show}
          onClose={onClose}
        />
        {ringOrder(sections.length, first).map((index, place) => {
          const { id, title, lead, rest } = sections[index];
          return (
            <section key={id} ref={(element) => { sectionRefs.current[index] = element; }} className="project-section" aria-labelledby={`${id}-title`}>
              <h2 id={`${id}-title`} className="sr-only">{title}</h2>
              <div ref={register(lead.project.id)} className="project-lead">
                <button
                  type="button"
                  data-crt-screen={lead.project.id}
                  className="project-screen project-lead__screen"
                  onClick={(event) => onOpen(lead.project, event.currentTarget)}
                  aria-label={`See ${lead.project.title}`}
                >
                  {/* The picture on screen and the next one load at once; the last waits until it is near. */}
                  <ProjectScreen
                    project={lead.project}
                    active={!covered && index === current && !cardPlaying}
                    lazy={place > 1}
                    className={projectScreen(lead.project)?.clip ? "" : "project-drift"}
                  />
                  {!reduceMotion && (
                    <ChannelFlip flipKey={String(ring.switches[index])} number={channelNumber(lead.project)} title={lead.project.title} osdClassName="project-lead__osd" />
                  )}
                </button>
                {/* The other names lie under this one unseen, so every section keeps the tallest one's height. */}
                <div className="project-lead__words">
                  <LeadCaption lead={lead} />
                  {sections.filter((other) => other.id !== id).map((other) => <LeadCaption key={other.id} lead={other.lead} ghost />)}
                </div>
              </div>
              <ul className="project-row">
                {rest.map((project) => (
                  <li key={project.id} ref={register(project.id)} data-enter="media">
                    <button
                      type="button"
                      className={"project-card" + (activeId === project.id ? " is-active" : "")}
                      onClick={(event) => onOpen(project, event.currentTarget.querySelector("[data-crt-screen]"))}
                      onPointerEnter={() => setHoveredId(project.id)}
                      onPointerLeave={() => setHoveredId((was) => (was === project.id ? null : was))}
                      onFocus={() => setHoveredId(project.id)}
                      onBlur={() => setHoveredId((was) => (was === project.id ? null : was))}
                    >
                      <span data-crt-screen={project.id} className="project-screen">
                        <ProjectScreen project={project} active={!covered && activeId === project.id} lazy />
                      </span>
                      <span className="project-card__name">{project.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {id === "client-websites" && (
                <CRTButton size="lg" className="project-section__action min-h-12" onClick={onHire}>Hire me for a website</CRTButton>
              )}
            </section>
          );
        })}
        {children}
      </div>
    </div>
  );
}
