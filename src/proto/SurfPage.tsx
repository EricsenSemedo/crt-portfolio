import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import ChannelFlip from "../components/ChannelFlip";
import TVStatic from "../components/TVStatic";
import CRTButton from "../components/CRTButton";
import { usePosterColor } from "../hooks/usePosterColor";
import type { Project } from "../types";
import Clip from "./Clip";
import { fullMedia, pitches } from "./pitches";
import { playSound } from "./sound";

interface SurfPageProps {
  projects: Project[];
  /** True while a project page covers the set: no keys, no playback. */
  covered: boolean;
  onOpen: (project: Project) => void;
  /** Sits over the picture, top left and top right. */
  corner?: ReactNode;
  cornerEnd?: ReactNode;
  /** Titles the list when it is made for one kind of visitor. */
  headline?: string;
  /** What he did, retold for that visitor. */
  did?: Record<string, string>;
  /** A second button beside "See the project". */
  action?: ReactNode;
  /** Shelves and the page's ending. */
  children: ReactNode;
}

// One wheel gesture is many small events; this keeps it to one channel.
const WHEEL_REST_MS = 420;
const SWIPE_PX = 56;

// The channel someone left on is still on when they come back.
const lastChannel = new Map<string, number>();

/**
 * Projects as a set that is already on. Up and down (keys, wheel, a swipe on the picture, the
 * rocker) change the channel through a short lineup, and past the last one lie the shelves.
 */
export default function SurfPage({ projects, covered, onOpen, corner, cornerEnd, headline, did, action, children }: SurfPageProps) {
  const reduceMotion = useReducedMotion();
  const lineupKey = projects.map((project) => project.id).join();
  const [index, setIndex] = useState(() => lastChannel.get(lineupKey) ?? 0);
  const pageRef = useRef<HTMLDivElement>(null);
  const setRef = useRef<HTMLElement>(null);
  const shelvesRef = useRef<HTMLDivElement>(null);
  const pictureRef = useRef<HTMLDivElement>(null);
  const wheelAt = useRef(0);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const [slipping, setSlipping] = useState(false);
  const project = projects[index] ?? projects[0];
  const pitch = pitches[project.id];
  const media = fullMedia(project);
  const glow = usePosterColor(media?.poster);

  const showShelves = useCallback(() => {
    shelvesRef.current?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }, [reduceMotion]);

  const tune = useCallback((next: number) => {
    if (next < 0) return;
    if (next >= projects.length) {
      showShelves();
      return;
    }
    playSound("static");
    lastChannel.set(lineupKey, next);
    setIndex(next);
  }, [lineupKey, projects.length, showShelves]);

  const onSet = useCallback(() => (pageRef.current?.scrollTop ?? 0) < 60, []);

  // The next picture is fetched while this one plays, so a flip never lands on an empty screen.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = projects[index + 1] && fullMedia(projects[index + 1]);
      if (!next) return;
      new Image().src = next.poster;
    }, 900);
    return () => window.clearTimeout(timer);
  }, [index, projects]);

  useEffect(() => {
    if (covered) return;
    function handleKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || !onSet()) return;
      const step = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      tune(index + step);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [covered, index, onSet, tune]);

  // Not passive: over the set, the wheel turns the channel instead of scrolling the page.
  useEffect(() => {
    const set = setRef.current;
    if (!set || covered) return;
    function handleWheel(event: WheelEvent) {
      if (!onSet() || event.ctrlKey || Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
      const down = event.deltaY > 0;
      const now = performance.now();
      const resting = now - wheelAt.current > WHEEL_REST_MS;
      if (!resting || !down || index < projects.length - 1) {
        event.preventDefault();
        event.stopPropagation();
      }
      if (!resting || Math.abs(event.deltaY) < 8) return;
      if (!down && index === 0) return;
      wheelAt.current = now;
      tune(index + (down ? 1 : -1));
    }
    set.addEventListener("wheel", handleWheel, { passive: false });
    return () => set.removeEventListener("wheel", handleWheel);
  }, [covered, index, onSet, projects.length, tune]);

  // While a finger drags, the picture slips like a set losing its vertical hold.
  function roll(distance: number) {
    const picture = pictureRef.current;
    if (!picture || reduceMotion) return;
    picture.style.setProperty("--roll", `${Math.max(-22, Math.min(22, distance / 7))}%`);
    picture.style.setProperty("--snow", String(Math.min(0.55, Math.abs(distance) / 260)));
  }

  function release() {
    pictureRef.current?.style.setProperty("--roll", "0%");
    pictureRef.current?.style.setProperty("--snow", "0");
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    dragged.current = false;
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current;
    if (gesture?.id !== event.pointerId) return;
    const x = event.clientX - gesture.x;
    const y = event.clientY - gesture.y;
    if (!gesture.moved && Math.hypot(x, y) > 10) {
      gesture.moved = true;
      setSlipping(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (gesture.moved) roll(Math.abs(y) > Math.abs(x) ? y : x);
  }

  function handlePointerEnd(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current;
    if (gesture?.id !== event.pointerId) return;
    drag.current = null;
    setSlipping(false);
    release();
    if (!gesture.moved || event.type === "pointercancel") return;
    dragged.current = true;
    const x = event.clientX - gesture.x;
    const y = event.clientY - gesture.y;
    const distance = Math.abs(y) > Math.abs(x) ? y : x;
    if (Math.abs(distance) > SWIPE_PX) tune(index + (distance < 0 ? 1 : -1));
  }

  return (
    <div ref={pageRef} tabIndex={-1} className="crt-page bg-page-tint h-full w-full overflow-y-auto text-crt-text">
      <div>
        <section ref={setRef} className="surf-set" aria-label="Now playing" style={{ ["--glow" as string]: glow ?? "47 91 255" }}>
          <div className="surf-set__light" aria-hidden="true" />
          <div
            className="surf-set__glass"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            onClick={() => { if (!dragged.current) onOpen(project); }}
          >
            <div ref={pictureRef} className="surf-set__picture">
              <Clip key={project.id} media={media} label={`${project.title} in use`} active={!covered} className="absolute inset-0" />
              <div className="surf-set__snow" aria-hidden="true"><TVStatic paused={!slipping} /></div>
            </div>
            {!reduceMotion && (
              <ChannelFlip flipKey={project.id} number={`2-${index + 1}`} title={project.title} osdClassName="surf-set__osd" />
            )}
            <div className="surf-set__shade" aria-hidden="true" />
          </div>

          <div className="surf-set__corner">{corner}{headline && <p className="surf-set__headline">{headline}</p>}</div>
          <div className="surf-set__corner surf-set__corner--end">{cornerEnd}</div>

          <div className="surf-set__copy">
            <div aria-live="polite">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={project.id}
                  className="surf-set__caption"
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.06 } }}
                  transition={{ delay: reduceMotion ? 0 : 0.16, duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                >
                  <h1 className="surf-set__name">{project.title}</h1>
                  <div>
                    <p className="surf-set__what">{pitch.what}</p>
                    <p className="surf-set__did">{did?.[project.id] ?? pitch.did}</p>
                    <p className="proof-chip">{pitch.proof}</p>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
            <div className="surf-set__actions">
              <CRTButton size="lg" className="min-h-12" onClick={() => onOpen(project)}>See the project</CRTButton>
              {action}
              <button type="button" className="surf-set__all" onClick={showShelves}>
                All projects <span aria-hidden="true">↓</span>
              </button>
            </div>
            <div className="surf-rocker" role="group" aria-label="Change channel">
              <button type="button" onClick={() => tune(index - 1)} disabled={index === 0} aria-label="Previous channel">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6" /></svg>
              </button>
              <ol className="surf-rocker__dial">
                {projects.map((item, itemIndex) => (
                  <li key={item.id}>
                    <button type="button" aria-label={item.title} aria-current={itemIndex === index ? "true" : undefined} onClick={() => tune(itemIndex)}>
                      {itemIndex + 1}
                    </button>
                  </li>
                ))}
              </ol>
              <button type="button" onClick={() => tune(index + 1)} aria-label={index === projects.length - 1 ? "All projects" : "Next channel"}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
              </button>
            </div>
          </div>

        </section>

        <div ref={shelvesRef} className="crt-content-container scroll-mt-0 px-2 pt-10 sm:px-6">{children}</div>
      </div>
    </div>
  );
}
