import { useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import CRTButton from "../components/CRTButton";
import TVStatic from "../components/TVStatic";
import { browseGroups, browseLineup } from "../data/browse";
import type { Project } from "../types";
import Clip from "./Clip";
import { fullMedia, lineup, pitches, SURF_LINEUP } from "./pitches";
import { playSound } from "./sound";

interface TapesPageProps {
  covered: boolean;
  onOpen: (project: Project, screen: Element | null) => void;
  corner?: ReactNode;
  cornerEnd?: ReactNode;
  children?: ReactNode;
}

type DeckState = "playing" | "changing" | "tracking";

const FONT_ID = "tape-handwriting";
const FLIGHT_MS = 1050;
const TRACKING_MS = 620;
// Stickers, pens and lean differ from tape to tape, the way a real shelf does.
const PAPERS = ["#efe4cb", "#e7c98b", "#e9d9b4", "#d9a78a", "#f3ead8", "#dcc9a0"];
const LEANS = [0, 0, -0.8, 0, 0.7, 0, 0, -0.5];

let lastTape = SURF_LINEUP[0];

/** One hand-lettered font, cut down to the letters on the tapes. */
function useHandwriting() {
  useEffect(() => {
    if (document.getElementById(FONT_ID)) return;
    const letters = [...new Set(browseLineup.map((project) => project.title).join(""))].join("");
    const link = document.createElement("link");
    link.id = FONT_ID;
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?family=Permanent+Marker&display=swap&text=${encodeURIComponent(letters)}`;
    document.head.append(link);
  }, []);
}

function Counter({ running }: { running: boolean }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [running]);
  return <>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</>;
}

/**
 * Projects as tapes on a shelf. Picking one pulls it out, turns it flat and feeds it to the player;
 * the set drops to its blue no-signal screen, tracks for a moment, then plays.
 */
export default function TapesPage({ covered, onOpen, corner, cornerEnd, children }: TapesPageProps) {
  const reduceMotion = useReducedMotion();
  const [tape, setTape] = useState<Project>(() => lineup([lastTape])[0]);
  const [deck, setDeck] = useState<DeckState>("playing");
  const [flying, setFlying] = useState<{ project: Project; rect: DOMRect; upright: boolean } | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLButtonElement>(null);
  const flyRef = useRef<HTMLDivElement>(null);
  const trackingTimer = useRef(0);
  const pitch = pitches[tape.id];
  useHandwriting();

  const play = useCallback((project: Project) => {
    lastTape = project.id;
    setTape(project);
    setFlying(null);
    setDeck("tracking");
    window.clearTimeout(trackingTimer.current);
    trackingTimer.current = window.setTimeout(() => setDeck("playing"), TRACKING_MS);
    // On a phone the shelf is below the set: come back up to see what the tape is.
    pageRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => () => window.clearTimeout(trackingTimer.current), []);

  function insert(project: Project, spine: Element | null) {
    if (flying) return;
    if (project === tape) {
      onOpen(project, screenRef.current);
      return;
    }
    if (reduceMotion || !spine) {
      lastTape = project.id;
      setTape(project);
      return;
    }
    playSound("click");
    const rect = spine.getBoundingClientRect();
    setDeck("changing");
    setFlying({ project, rect, upright: rect.height > rect.width });
  }

  function step(direction: 1 | -1) {
    const next = browseLineup[(browseLineup.indexOf(tape) + direction + browseLineup.length) % browseLineup.length];
    insert(next, document.querySelector(`[data-tape="${next.id}"]`));
  }

  useEffect(() => {
    const element = flyRef.current;
    const slot = slotRef.current?.getBoundingClientRect();
    if (!flying || !element || !slot) return;
    const { project, rect, upright } = flying;
    const x = slot.left + slot.width / 2 - (rect.left + rect.width / 2);
    const y = slot.top + slot.height / 2 - (rect.top + rect.height / 2);
    const fit = (slot.width * 0.96) / Math.max(rect.width, rect.height);
    const turn = upright ? -90 : 0;
    const pull = upright ? "translate3d(0, -52px, 90px)" : "translate3d(14px, -10px, 90px)";
    const animation = element.animate([
      { transform: "translate3d(0, 0, 0)", easing: "cubic-bezier(.2, .8, .3, 1)" },
      { transform: `${pull} rotateY(${upright ? -34 : 0}deg) rotateX(${upright ? 0 : -22}deg)`, offset: 0.26, easing: "cubic-bezier(.5, 0, .2, 1)" },
      { transform: `translate3d(${x}px, ${y}px, 60px) rotateZ(${turn}deg) scale(${fit * 1.05})`, offset: 0.72, easing: "ease-in" },
      { transform: `translate3d(${x}px, ${y}px, 0) rotateZ(${turn}deg) scale(${fit})`, opacity: 1, offset: 0.84, easing: "cubic-bezier(.6, 0, .9, .5)" },
      { transform: `translate3d(${x}px, ${y}px, -40px) rotateZ(${turn}deg) scale(${fit * 0.93})`, opacity: 0 },
    ], { duration: FLIGHT_MS, fill: "forwards" });
    const clunk = window.setTimeout(() => playSound("clunk"), FLIGHT_MS * 0.84);
    animation.onfinish = () => play(project);
    return () => {
      window.clearTimeout(clunk);
      animation.onfinish = null;
      animation.cancel();
    };
  }, [flying, play]);

  return (
    <div ref={pageRef} tabIndex={-1} className="crt-page bg-page-tint h-full w-full overflow-y-auto text-crt-text">
      <div className="tapes">
        <div className="cases__top tapes__top">{corner ?? <span />}{cornerEnd}</div>
        <section className="tapes__stage" aria-label="Now playing">
          <div className="tapes__unit">
            <div className="cabinet">
              <button ref={screenRef} type="button" className="cabinet__glass" onClick={() => onOpen(tape, screenRef.current)} aria-label={`See ${tape.title}`}>
                {deck !== "changing" && <Clip key={tape.id} media={fullMedia(tape)} label="" active={!covered} className="absolute inset-0" />}
                {deck === "changing" && <span className="cabinet__blue">PLAY <i>▶</i></span>}
                {deck === "tracking" && <span className="cabinet__tracking" aria-hidden="true"><TVStatic /></span>}
              </button>
            </div>
            <div className={"vcr is-" + deck}>
              <div ref={slotRef} className="vcr__slot"><span /></div>
              <p className="vcr__display" aria-hidden="true">
                <span>{deck === "playing" ? "▶" : "▲"}</span> <Counter key={tape.id} running={deck === "playing" && !covered} />
              </p>
              <div className="vcr__keys">
                <button type="button" onClick={() => step(-1)} aria-label="Previous tape"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6v12l-8-6zM7 6h2v12H7z" /></svg></button>
                <button type="button" onClick={() => step(1)} aria-label="Next tape"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6v12l8-6zM15 6h2v12h-2z" /></svg></button>
              </div>
            </div>
          </div>
          <div key={tape.id} className="tapes__about" aria-live="polite">
            <h1>{tape.title}</h1>
            <p className="tapes__what">{pitch.what}</p>
            <p className="tapes__did">{pitch.did}</p>
            <p className="proof-chip">{pitch.proof}</p>
            <CRTButton size="lg" className="min-h-12" onClick={() => onOpen(tape, screenRef.current)}>See the project</CRTButton>
          </div>
        </section>

        <section className="tape-shelf" aria-label="All tapes">
          {browseGroups.map((group) => (
            <div key={group.id} className="tape-shelf__group">
              <ul>
                {group.projects.map((project) => {
                  const spot = browseLineup.indexOf(project);
                  const out = tape === project || flying?.project === project;
                  return (
                    <li key={project.id} style={{ "--paper": PAPERS[spot % PAPERS.length], "--lean": `${LEANS[spot % LEANS.length]}deg` } as CSSProperties}>
                      <button
                        type="button"
                        data-tape={project.id}
                        className={"tape" + (out ? " is-out" : "")}
                        aria-label={out ? `${project.title}, in the player` : `Play ${project.title}`}
                        onClick={(event) => insert(project, event.currentTarget)}
                      >
                        <span className="tape__label">{project.title}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <h2>{group.title}</h2>
            </div>
          ))}
        </section>
        <div className="crt-content-container px-2 sm:px-6">{children}</div>
      </div>
      {flying && (
        <div className="tape-fly" aria-hidden="true">
          <div
            ref={flyRef}
            className={"tape-fly__box" + (flying.upright ? " is-upright" : "")}
            style={{
              left: flying.rect.left, top: flying.rect.top, width: flying.rect.width, height: flying.rect.height,
              "--paper": PAPERS[browseLineup.indexOf(flying.project) % PAPERS.length],
            } as CSSProperties}
          >
            <span className="tape tape--loose"><span className="tape__label">{flying.project.title}</span></span>
            <span className="tape-fly__side" />
          </div>
        </div>
      )}
    </div>
  );
}
