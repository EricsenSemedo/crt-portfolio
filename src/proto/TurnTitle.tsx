import { useReducedMotion } from "framer-motion";
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { createDrumMotion, type DrumMotion } from "./drumMotion";

export interface TurnSection {
  id: string;
  /** The short word on the drum. */
  label: string;
  /** The end of the label, left off on a phone. */
  tail?: string;
  title: string;
}

interface TurnTitleProps {
  headRef: RefObject<HTMLElement | null>;
  sections: TurnSection[];
  current: number;
  /** Rolls from word to word by itself, once round. */
  idle: boolean;
  paused: boolean;
  /** Small, at the top of the page. */
  stuck: boolean;
  onPick: (section: number) => void;
  /** The idle roll has brought this section to the marker. */
  onRoll: (section: number) => void;
  corner?: ReactNode;
  cornerEnd?: ReactNode;
}

// Enough repeats for the widest screens; the ones a drum has no room for stay hidden.
const COPIES = [0, 1, 2, 3, 4, 5];

/** The big rolling title, as a drum that turns to the section you are in and picks one when you turn it. */
export default function TurnTitle({ headRef, sections, current, idle, paused, stuck, onPick, onRoll, corner, cornerEnd }: TurnTitleProps) {
  const reduceMotion = useReducedMotion();
  const surfaceRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const drumRef = useRef<HTMLDivElement>(null);
  const motionRef = useRef<DrumMotion | null>(null);
  const pickRef = useRef(onPick);
  const rollRef = useRef(onRoll);

  useLayoutEffect(() => {
    pickRef.current = onPick;
    rollRef.current = onRoll;
  }, [onPick, onRoll]);

  useLayoutEffect(() => {
    if (reduceMotion || !surfaceRef.current || !stageRef.current || !drumRef.current) return;
    const motion = createDrumMotion(surfaceRef.current, stageRef.current, drumRef.current, (section) => pickRef.current(section), (section) => rollRef.current(section));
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
    motionRef.current?.turnTo(section, true);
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
    <header ref={headRef} className={"turn-head" + (reduceMotion ? " is-still" : "")}>
      <div className="turn-head__view">
        <nav className="turn-head__nav" aria-label="Project sections" onKeyDown={handleKeyDown}>
          {sections.map((section, index) => (
            <button key={section.id} type="button" aria-label={section.title} aria-current={index === current ? "true" : undefined} onClick={() => pick(index)}>
              {section.label}{section.tail && <span className="turn-head__tail">{section.tail}</span>}
            </button>
          ))}
        </nav>
        {!reduceMotion && (
          <div ref={surfaceRef} className="turn-head__surface" aria-hidden="true">
            <div ref={stageRef} className="turn-head__stage">
              <div ref={drumRef} className="turn-head__drum">
                {COPIES.flatMap((copy) => sections.map((section, index) => (
                  <span key={`${copy}-${section.id}`} className="turn-head__word" data-section={index}>
                    {[...section.label + (section.tail ?? "")].map((letter, letterIndex) => (
                      <span key={letterIndex} className={letterIndex >= section.label.length ? "turn-head__tail" : undefined}>{letter === " " ? "\u00a0" : letter}</span>
                    ))}
                  </span>
                )))}
              </div>
            </div>
          </div>
        )}
        <div className="turn-head__key">{corner}</div>
        <div className="turn-head__key turn-head__key--end">{cornerEnd}</div>
      </div>
    </header>
  );
}
