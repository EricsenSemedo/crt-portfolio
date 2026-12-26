import { useReducedMotion } from "framer-motion";
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import CRTButton from "../components/CRTButton";
import TVStatic from "../components/TVStatic";
import { browseGroups, browseMedia } from "../data/browse";
import { useTouchOnly } from "../hooks/useSpotlight";
import type { Project } from "../types";
import Clip from "./Clip";
import { CASE_LINEUP, fullMedia, lineup, pitches } from "./pitches";

interface CasesPageProps {
  covered: boolean;
  onOpen: (project: Project, screen: Element | null) => void;
  corner?: ReactNode;
  cornerEnd?: ReactNode;
  children?: ReactNode;
}

const cases = lineup(CASE_LINEUP);
const indexGroups = browseGroups
  .map((group) => ({ ...group, projects: group.projects.filter((project) => !cases.includes(project)) }))
  .filter((group) => group.projects.length > 0);

function CaseRow({ project, covered, onOpen }: { project: Project; covered: boolean; onOpen: CasesPageProps["onOpen"] }) {
  const pitch = pitches[project.id];
  const screenRef = useRef<HTMLButtonElement>(null);
  const open = () => onOpen(project, screenRef.current);
  return (
    <li className="case">
      <button ref={screenRef} type="button" data-enter="media" className="case__screen" onClick={open} aria-label={`See ${project.title}`}>
        <Clip media={fullMedia(project)} label="" active={!covered} whenVisible className="absolute inset-0" />
      </button>
      <div>
        <h2 data-enter="heading">{project.title}</h2>
        <dl className="case-lines">
          <div data-enter="copy"><dt>The problem</dt><dd>{pitch.problem}</dd></div>
          <div data-enter="copy"><dt>What I did</dt><dd>{pitch.did}</dd></div>
          <div data-enter="copy"><dt>How it turned out</dt><dd>{pitch.outcome}</dd></div>
        </dl>
        <CRTButton data-enter="copy" variant="secondary" className="min-h-12" onClick={open}>See the project</CRTButton>
      </div>
    </li>
  );
}

/**
 * Every other project as one list of names. With a mouse or keys, a small screen follows the list
 * and tunes to the row you are on; on a phone, pressing a row opens its clip in place.
 */
function ProjectIndex({ onOpen, covered }: { onOpen: CasesPageProps["onOpen"]; covered: boolean }) {
  const touchOnly = useTouchOnly();
  const reduceMotion = useReducedMotion();
  const listRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<Project | null>(null);
  // With a mouse the small screen is always tuned to something, so it reads as a screen at once.
  const active = picked ?? (touchOnly ? null : indexGroups[0].projects[0]);
  const [top, setTop] = useState(0);

  function tune(project: Project, row: HTMLElement) {
    const list = listRef.current;
    if (!list) return;
    const listRect = list.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    const height = screenRef.current?.offsetHeight ?? 0;
    const middle = rowRect.top - listRect.top + rowRect.height / 2 - height / 2;
    setTop(Math.max(0, Math.min(listRect.height - height, middle)));
    setPicked(project);
  }

  return (
    <div ref={listRef} className="index">
      {indexGroups.map((group) => (
        <section key={group.id} aria-labelledby={`index-${group.id}`}>
          <h3 id={`index-${group.id}`} data-enter="heading">{group.title}</h3>
          <ul>
            {group.projects.map((project) => {
              const open = active === project;
              return (
                <li key={project.id} data-enter="copy" className={open ? "is-active" : undefined}>
                  <button
                    type="button"
                    className="index__row"
                    aria-expanded={touchOnly ? open : undefined}
                    onPointerEnter={(event) => { if (event.pointerType === "mouse") tune(project, event.currentTarget); }}
                    onFocus={(event) => { if (!touchOnly) tune(project, event.currentTarget); }}
                    onClick={() => {
                      if (touchOnly) setPicked(open ? null : project);
                      else onOpen(project, screenRef.current);
                    }}
                  >
                    {touchOnly && browseMedia(project) && <img src={browseMedia(project)!.poster} alt="" loading="lazy" />}
                    <span className="index__name">{project.title}</span>
                    <span className="index__what">{pitches[project.id].proof}</span>
                  </button>
                  {touchOnly && open && (
                    <div className="index__open">
                      <div className="index__inline" data-index-screen>
                        <Clip media={fullMedia(project)} label={`${project.title} in use`} active={!covered} className="absolute inset-0" />
                      </div>
                      <p>{pitches[project.id].what}</p>
                      <CRTButton className="min-h-12 w-full" onClick={() => onOpen(project, document.querySelector("[data-index-screen]"))}>See the project</CRTButton>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {!touchOnly && (
        <div ref={screenRef} className="index__screen" style={{ "--top": `${top}px` } as CSSProperties} aria-hidden="true">
          {active && <Clip key={active.id} media={fullMedia(active)} label="" active={!covered} whenVisible className="absolute inset-0" />}
          {active && !reduceMotion && <span key={`snow-${active.id}`} className="index__snow"><TVStatic /></span>}
        </div>
      )}
    </div>
  );
}

/** Three big projects told in three lines each, then everything else as a list you can skim. */
export default function CasesPage({ covered, onOpen, corner, cornerEnd, children }: CasesPageProps) {
  return (
    <div tabIndex={-1} className="crt-page bg-page-tint h-full w-full overflow-y-auto text-crt-text">
      <div>
        <div className="cases__top">{corner ?? <span />}{cornerEnd}</div>
        <div className="crt-content-container px-2 sm:px-6">
          <h1 data-enter="heading" className="cases__title">Start with these three</h1>
          <ol className="cases">
            {cases.map((project) => <CaseRow key={project.id} project={project} covered={covered} onOpen={onOpen} />)}
          </ol>
          <h2 data-enter="heading" className="cases__title cases__title--index">Everything else</h2>
          <ProjectIndex onOpen={onOpen} covered={covered} />
          {children}
        </div>
      </div>
    </div>
  );
}
