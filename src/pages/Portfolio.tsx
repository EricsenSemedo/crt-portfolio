import { AnimatePresence, useReducedMotion } from "framer-motion";
import { useCallback, useRef, useState } from "react";
import CRTButton from "../components/CRTButton";
import { ProjectDetailView, ProjectSections } from "../components/portfolio";
import ScreenCarry, { type ScreenCarryFlight } from "../components/portfolio/ScreenCarry";
import { browseLineup, projectScreen } from "../data/browse";
import type { NavigateFunction, Project } from "../types";

function cardScreen(id: string) {
  return document.querySelector(`[data-crt-screen="${id}"]`);
}

function demoRect() {
  return document.querySelector("[data-carry-target]")?.getBoundingClientRect() ?? null;
}

function inView(rect: DOMRect | null | undefined): rect is DOMRect {
  return Boolean(rect && rect.bottom > 0 && rect.top < window.innerHeight);
}

interface PortfolioProps {
  onNavigate?: NavigateFunction;
  onAir: boolean;
  section: string | null;
  sectionLinked: boolean;
  onSection: (id: string) => void;
  selectedProject: Project | null;
  onOpenProject: (project: Project) => void;
  onCloseProject: () => void;
  onClose?: () => void;
}

export default function Portfolio({ onNavigate, onAir, section, sectionLinked, onSection, selectedProject, onOpenProject, onCloseProject, onClose }: PortfolioProps) {
  const backgroundRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const [flight, setFlight] = useState<ScreenCarryFlight | null>(null);
  const flightKey = useRef(0);
  const endFlight = useCallback(() => setFlight(null), []);

  // The clicked screen carries into the project page, and back to its place on close.
  function openWithCarry(project: Project, screen: Element | null) {
    const src = projectScreen(project)?.poster;
    if (src && screen && !reduceMotion) {
      setFlight({ key: ++flightKey.current, src, from: () => screen.getBoundingClientRect(), to: demoRect, direction: "open" });
    }
    onOpenProject(project);
  }

  function closeWithCarry() {
    const src = selectedProject ? projectScreen(selectedProject)?.poster : undefined;
    const from = demoRect();
    // After flipping channels this is the screen of the project now showing. Only carry it home
    // when both ends are on screen.
    const screen = selectedProject ? cardScreen(selectedProject.id) : null;
    if (src && inView(from) && inView(screen?.getBoundingClientRect()) && !reduceMotion) {
      setFlight({ key: ++flightKey.current, src, from: () => from, to: () => screen?.getBoundingClientRect() ?? null, direction: "close" });
    }
    onCloseProject();
  }

  return (
    <>
      <div ref={backgroundRef} className="h-full">
        <ProjectSections
          onAir={onAir}
          section={section}
          sectionLinked={sectionLinked}
          onSection={onSection}
          openedProject={selectedProject}
          onOpen={openWithCarry}
          onHire={() => onNavigate?.("start-project")}
          onClose={onClose}
        >
          <footer data-enter="copy" className="border-t border-crt-border-subtle px-4 py-10" aria-label="Projects navigation">
            <div className="flex flex-wrap justify-center gap-4">
              <CRTButton onClick={() => onNavigate?.("home")} variant="secondary">Back to Profile</CRTButton>
              <CRTButton onClick={() => onNavigate?.("contact")} variant="primary">Contact Me</CRTButton>
            </div>
          </footer>
        </ProjectSections>
      </div>

      {/* Project Detail Overlay */}
      <AnimatePresence custom={flight?.direction === "close"}>
        {selectedProject && (
          <ProjectDetailView
            key="project-detail"
            project={selectedProject}
            lineup={browseLineup}
            onOpenProject={onOpenProject}
            onContact={() => onNavigate?.("contact")}
            onHire={() => onNavigate?.("start-project")}
            onClose={closeWithCarry}
            carried={flight?.direction === "open"}
            backgroundRef={backgroundRef}
          />
        )}
      </AnimatePresence>
      {flight && <ScreenCarry key={flight.key} flight={flight} onDone={endFlight} />}
    </>
  );
}
