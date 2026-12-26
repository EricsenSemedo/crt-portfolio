import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, type RefObject } from "react";
import ChannelFlip from "../components/ChannelFlip";
import CRTIconButton from "../components/CRTIconButton";
import { channelNumber } from "../data/browse";
import { useModalAccessibility } from "../hooks/useModalAccessibility";
import type { NavigateFunction, Project } from "../types";
import ShortProject from "./ShortProject";
import type { NextStep } from "./pitches";
import { playSound } from "./sound";
import type { FormatId } from "./variant";

interface ProtoProjectViewProps {
  project: Project;
  lineup: Project[];
  format: FormatId;
  /** Overrides who the page's last call speaks to. */
  step?: NextStep;
  /** What he did, retold for one kind of visitor. */
  did?: string;
  onOpenProject: (project: Project) => void;
  onNavigate?: NavigateFunction;
  onClose: () => void;
  backgroundRef: RefObject<HTMLElement | null>;
}

/** A project page that fills the set. It fades in over the list because its picture is already playing there. */
export default function ProtoProjectView({ project, lineup, format, step, did, onOpenProject, onNavigate, onClose, backgroundRef }: ProtoProjectViewProps) {
  const reduceMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);
  const index = Math.max(0, lineup.findIndex((item) => item.id === project.id));
  const next = lineup[(index + 1) % lineup.length];
  const previous = lineup[(index - 1 + lineup.length) % lineup.length];

  useModalAccessibility({ isOpen: true, dialogRef, backgroundRef, onClose, initialFocus: "dialog" });

  // Arrow keys scroll the page straight away.
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      dialogRef.current?.querySelector<HTMLElement>(`[data-project="${project.id}"]`)?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [project.id]);

  function open(target: Project) {
    playSound("static");
    onOpenProject(target);
  }

  return (
    <motion.div
      ref={dialogRef}
      className="fixed inset-0 z-50 bg-crt-base outline-none"
      role="dialog"
      aria-modal="true"
      aria-label={project.title}
      tabIndex={-1}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduceMotion ? 0.01 : 0.22, ease: "easeOut" }}
    >
      <div className="proto-bar">
        <CRTIconButton onClick={onClose} variant="accent" text="Back" className="h-full px-4 sm:px-5" label="Back to all projects">
          <svg className="block h-5 w-5 fill-none stroke-current" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m15 18-6-6 6-6" strokeWidth="2.4" strokeLinecap="square" />
          </svg>
        </CRTIconButton>
        <p className="font-mono text-crt-text-secondary" aria-live="polite">CH {channelNumber(project)}</p>
        <div className="flex h-full items-center">
          {([["Previous", previous, "m15 18-6-6 6-6"], ["Next", next, "m9 6 6 6-6 6"]] as const).map(([label, target, path]) => (
            <CRTIconButton key={label} onClick={() => open(target)} className="h-full px-4" label={`${label} channel: ${target.title}`}>
              <svg className="block h-5 w-5 fill-none stroke-current" viewBox="0 0 24 24" aria-hidden="true">
                <path d={path} strokeWidth="2.4" strokeLinecap="square" />
              </svg>
            </CRTIconButton>
          ))}
        </div>
      </div>
      <AnimatePresence initial={false}>
        <motion.div
          key={project.id}
          className="absolute inset-0 pt-14"
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: "-4%", scaleY: 1.06 }}
          animate={{ opacity: 1, y: "0%", scaleY: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.08 } }}
          transition={reduceMotion ? { duration: 0.01 } : { delay: 0.12, duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
        >
          <ShortProject project={project} next={next} format={format} step={step} did={did} onNext={() => open(next)} onNavigate={onNavigate} />
        </motion.div>
      </AnimatePresence>
      {!reduceMotion && <ChannelFlip flipKey={project.id} number={channelNumber(project)} title={project.title} osdClassName="right-5 top-20 sm:right-8" />}
    </motion.div>
  );
}
