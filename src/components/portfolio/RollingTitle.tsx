import { useReducedMotion } from "framer-motion";
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from "react";
import { createDrumMotion, type DrumMotion } from "../../utils/titleDrumMotion";
import HomeButton from "../HomeButton";

interface RollingTitleSection {
  id: string;
  /** The short word on the title. */
  label: string;
  /** The end of the label, left off on a phone. */
  tail?: string;
  title: string;
}

interface RollingTitleProps {
  headRef: RefObject<HTMLElement | null>;
  sections: RollingTitleSection[];
  current: number;
  /** Rolls from word to word by itself, once round. */
  idle: boolean;
  paused: boolean;
  /** Small, at the top of the page. */
  stuck: boolean;
  onPick: (section: number) => void;
  /** The idle roll has brought this section to the marker. */
  onRoll: (section: number) => void;
  onClose?: () => void;
}

/** The big rolling title, as a drum that turns to the section you are in and picks one when you turn it. */
export default function RollingTitle({ headRef, sections, current, idle, paused, stuck, onPick, onRoll, onClose }: RollingTitleProps) {
  const reduceMotion = useReducedMotion();
  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const motionRef = useRef<DrumMotion | null>(null);
  const startRef = useRef(current);
  const pickRef = useRef(onPick);
  const rollRef = useRef(onRoll);

  useLayoutEffect(() => {
    pickRef.current = onPick;
    rollRef.current = onRoll;
  }, [onPick, onRoll]);

  useLayoutEffect(() => {
    if (reduceMotion || !surfaceRef.current || !canvasRef.current) return;
    const motion = createDrumMotion({
      surface: surfaceRef.current,
      canvas: canvasRef.current,
      words: sections,
      start: startRef.current,
      onPick: (section) => pickRef.current(section),
      onRoll: (section) => rollRef.current(section),
    });
    motionRef.current = motion;
    return () => {
      motion.destroy();
      motionRef.current = null;
    };
  }, [reduceMotion, sections]);

  useEffect(() => {
    motionRef.current?.setIdle(idle);
    if (!idle) motionRef.current?.turnTo(current);
  }, [current, idle, reduceMotion]);

  useEffect(() => {
    motionRef.current?.setPaused(paused);
  }, [paused, reduceMotion]);

  useLayoutEffect(() => {
    motionRef.current?.setStuck(stuck);
  }, [stuck, reduceMotion]);

  function pick(section: number) {
    motionRef.current?.turnTo(section);
    onPick(section);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (current + step + sections.length) % sections.length;
    event.currentTarget.querySelectorAll<HTMLButtonElement>("button")[next]?.focus({ preventScroll: true });
    pick(next);
  }

  return (
    <header ref={headRef} className={"rolling-title" + (reduceMotion ? " is-still" : "")}>
      <div className="rolling-title__view">
        <nav className="rolling-title__nav" aria-label="Project sections" onKeyDown={handleKeyDown}>
          {sections.map((section, index) => (
            <button key={section.id} type="button" aria-label={section.title} aria-current={index === current ? "true" : undefined} onClick={() => pick(index)}>
              {section.label}{section.tail && <span className="rolling-title__tail">{section.tail}</span>}
            </button>
          ))}
        </nav>
        {!reduceMotion && (
          <div ref={surfaceRef} className="rolling-title__surface" aria-hidden="true">
            <canvas ref={canvasRef} className="rolling-title__drum" />
          </div>
        )}
        <div className="rolling-title__home"><HomeButton onClick={onClose} className="h-12" /></div>
      </div>
    </header>
  );
}
