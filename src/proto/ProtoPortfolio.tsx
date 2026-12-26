import { AnimatePresence, useReducedMotion } from "framer-motion";
import { useCallback, useRef, useState } from "react";
import CRTButton from "../components/CRTButton";
import { ProjectShelves } from "../components/portfolio";
import ScreenCarry, { type ScreenCarryFlight } from "../components/portfolio/ScreenCarry";
import { browseGroups, browseLineup, browseMedia } from "../data/browse";
import type { NavigateFunction, Project } from "../types";
import NextStepCard from "./NextStepCard";
import ProtoProjectView from "./ProtoProjectView";
import SurfPage from "./SurfPage";
import { HomeKey, SoundKey } from "./TopKeys";
import { lineup, SURF_LINEUP } from "./pitches";
import type { FlowId, FormatId } from "./variant";

interface ProtoPortfolioProps {
  format: FormatId;
  flow: FlowId;
  onNavigate?: NavigateFunction;
  selectedProject: Project | null;
  onOpenProject: (project: Project) => void;
  onCloseProject: () => void;
  onClose: () => void;
}

const surfProjects = lineup(SURF_LINEUP);

/** Projects in one of the new formats. Each keeps his shelves and opens the short project page. */
export default function ProtoPortfolio({ format, flow, onNavigate, selectedProject, onOpenProject, onCloseProject, onClose }: ProtoPortfolioProps) {
  const backgroundRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const [flight, setFlight] = useState<ScreenCarryFlight | null>(null);
  const flightKey = useRef(0);
  const endFlight = useCallback(() => setFlight(null), []);
  // The remote has its own way back to the room.
  const home = flow === "remote" ? undefined : <HomeKey onClose={onClose} />;

  function openFromShelf(project: Project, screen: Element | null) {
    const src = browseMedia(project)?.poster;
    if (src && screen && !reduceMotion) {
      setFlight({
        key: ++flightKey.current,
        src,
        from: () => screen.getBoundingClientRect(),
        to: () => document.querySelector("[data-carry-target]")?.getBoundingClientRect() ?? null,
        direction: "open",
      });
    }
    onOpenProject(project);
  }

  const shelves = (
    <ProjectShelves
      groups={browseGroups}
      onOpen={openFromShelf}
      groupActions={{ "client-websites": <CRTButton onClick={() => onNavigate?.("start-project")}>Hire me for a website</CRTButton> }}
    />
  );

  return (
    <>
      <div ref={backgroundRef} className="h-full">
        <SurfPage projects={surfProjects} covered={Boolean(selectedProject)} onOpen={onOpenProject} corner={home} cornerEnd={<SoundKey />}>
          {shelves}
          <NextStepCard step="hiring" onNavigate={onNavigate} className="page-ending" />
        </SurfPage>
      </div>
      <AnimatePresence>
        {selectedProject && (
          <ProtoProjectView
            key="project"
            project={selectedProject}
            lineup={browseLineup}
            format={format}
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
