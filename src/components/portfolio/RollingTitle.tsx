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

// Enough repeats for the widest screens; the ones a drum has no room for stay hidden.
const COPIES = [0, 1, 2, 3, 4, 5];

/** The big rolling title, as a drum that turns to the section you are in and picks one when you turn it. */
export default function RollingTitle({ headRef, sections, current, idle, paused, stuck, onPick, onRoll, onClose }: RollingTitleProps) {
  const reduceMotion = useReducedMotion();
  const surfaceRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const drumRef = useRef<HTMLDivElement>(null);
  const motionRef = useRef<DrumMotion | null>(null);
  const startRef = useRef(current);
  const pickRef = useRef(onPick);
  const rollRef = useRef(onRoll);

  useLayoutEffect(() => {
    pickRef.current = onPick;
    rollRef.current = onRoll;
  }, [onPick, onRoll]);

  useLayoutEffect(() => {
    if (reduceMotion || !surfaceRef.current || !stageRef.current || !drumRef.current) return;
    const motion = createDrumMotion({
      surface: surfaceRef.current,
      stage: stageRef.current,
      drum: drumRef.current,
      start: startRef.current,
      onPick: (section) => pickRef.current(section),
      onRoll: (section) => rollRef.current(section),
    });
    motionRef.current = motion;
    return () => {
      motion.destroy();
      motionRef.current = null;
    };
  }, [reduceMotion]);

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
            <div ref={stageRef} className="rolling-title__stage">
              <div ref={drumRef} className="rolling-title__drum">
                {COPIES.flatMap((copy) => sections.map((section, index) => (
                  <span key={`${copy}-${section.id}`} className="rolling-title__word" data-section={index}>
                    {[...section.label + (section.tail ?? "")].map((letter, letterIndex) => (
                      <span key={letterIndex} className={letterIndex >= section.label.length ? "rolling-title__tail" : undefined}>{letter === " " ? "\u00a0" : letter}</span>
                    ))}
                  </span>
                )))}
              </div>
            </div>
          </div>
        )}
        <div className="rolling-title__home"><HomeButton onClick={onClose} className="h-12" /></div>
      </div>
    </header>
  );
}
