import { AnimatePresence, useReducedMotion } from "framer-motion";
import { lazy, Suspense, useCallback, useMemo, useRef, useState } from "react";
import CRTButton from "../components/CRTButton";
import { ProjectShelves } from "../components/portfolio";
import ScreenCarry, { type ScreenCarryFlight } from "../components/portfolio/ScreenCarry";
import { browseGroups, browseLineup, browseMedia } from "../data/browse";
import type { NavigateFunction, Project } from "../types";
import { audiences, type AudienceId } from "./audiences";
import NextStepCard, { LINKEDIN_URL } from "./NextStepCard";
import ProtoProjectView from "./ProtoProjectView";
import SurfPage from "./SurfPage";
import { HomeKey, SoundKey } from "./TopKeys";
import { lineup, SURF_LINEUP } from "./pitches";
import type { FlowId, FormatId } from "./variant";

// Only the version on screen is downloaded.
const CasesPage = lazy(() => import("./CasesPage"));
const TapesPage = lazy(() => import("./TapesPage"));
const TurnPage = lazy(() => import("./TurnPage"));

interface ProtoPortfolioProps {
  format: FormatId;
  flow: FlowId;
  /** Set on the "Who's watching?" links: its own order, words and closing step. */
  audienceId?: AudienceId | null;
  onNavigate?: NavigateFunction;
  selectedProject: Project | null;
  onOpenProject: (project: Project) => void;
  onCloseProject: () => void;
  onClose: () => void;
}

const LINK_CLASS = "inline-flex min-h-12 items-center border border-crt-border-secondary px-5 font-mono text-crt-text transition-colors hover:bg-crt-text hover:text-[#111] focus-visible:outline-2 focus-visible:outline-crt-accent-text";

/** Projects in one of the new formats. Each keeps his shelves and opens the short project page. */
export default function ProtoPortfolio({ format, flow, audienceId, onNavigate, selectedProject, onOpenProject, onCloseProject, onClose }: ProtoPortfolioProps) {
  const backgroundRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const [flight, setFlight] = useState<ScreenCarryFlight | null>(null);
  const flightKey = useRef(0);
  const endFlight = useCallback(() => setFlight(null), []);
  const audience = audienceId ? audiences[audienceId] : null;
  const covered = Boolean(selectedProject);
  const surfProjects = useMemo(() => lineup(audience?.lineup ?? SURF_LINEUP), [audience]);
  const groups = audience ? audience.shelves.flatMap((id) => browseGroups.filter((group) => group.id === id)) : browseGroups;
  const step = audience?.step ?? "hiring";
  // The remote has its own way back to the room.
  const home = flow === "remote" ? undefined : <HomeKey onClose={onClose} />;

  function openWithCarry(project: Project, screen: Element | null) {
    const src = browseMedia(project)?.poster;
    if (src && screen && !reduceMotion) {
      const from = screen.getBoundingClientRect();
      setFlight({
        key: ++flightKey.current,
        src,
        from: () => from,
        to: () => document.querySelector("[data-carry-target]")?.getBoundingClientRect() ?? null,
        direction: "open",
      });
    }
    onOpenProject(project);
  }

  const ending = <NextStepCard step={step} onNavigate={onNavigate} className="page-ending" />;
  const corners = { corner: home, cornerEnd: <SoundKey /> };

  return (
    <>
      <div ref={backgroundRef} className="h-full">
        <Suspense fallback={<div className="crt-page h-full bg-page-tint" />}>
          {format === "cases" && !audience ? (
            <CasesPage covered={covered} onOpen={openWithCarry} {...corners}>{ending}</CasesPage>
          ) : format === "tapes" && !audience ? (
            <TapesPage covered={covered} onOpen={openWithCarry} {...corners}>{ending}</TapesPage>
          ) : format === "turn" && !audience ? (
            <TurnPage covered={covered} onOpen={openWithCarry} onNavigate={onNavigate} {...corners}>{ending}</TurnPage>
          ) : (
            <SurfPage
              key={audienceId ?? "all"}
              projects={surfProjects}
              covered={covered}
              onOpen={onOpenProject}
              did={audience?.did}
              headline={audience?.headline}
              action={audience && (audience.step === "website"
                ? <button type="button" className={LINK_CLASS} onClick={() => onNavigate?.("start-project")}>Hire me for a website</button>
                : <a className={LINK_CLASS} href={LINKEDIN_URL} target="_blank" rel="noopener noreferrer">Message me on LinkedIn</a>)}
              {...corners}
            >
              <ProjectShelves
                groups={groups}
                onOpen={openWithCarry}
                groupActions={audience ? undefined : { "client-websites": <CRTButton onClick={() => onNavigate?.("start-project")}>Hire me for a website</CRTButton> }}
              />
              {ending}
            </SurfPage>
          )}
        </Suspense>
      </div>
      <AnimatePresence>
        {selectedProject && (
          <ProtoProjectView
            key="project"
            project={selectedProject}
            lineup={browseLineup}
            format={audience ? "surf" : format}
            step={audience?.step}
            did={audience?.did[selectedProject.id]}
            onOpenProject={onOpenProject}
            onNavigate={onNavigate}
            onClose={onCloseProject}
            backgroundRef={backgroundRef}
          />
        )}
      </AnimatePresence>
      {flight && <ScreenCarry key={flight.key} flight={flight} onDone={endFlight} />}
    </>
  );
}
