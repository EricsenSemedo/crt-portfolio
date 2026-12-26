import { useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import ChannelFlip from "../components/ChannelFlip";
import CRTActionLink from "../components/CRTActionLink";
import CRTButton from "../components/CRTButton";
import useScrollMotion from "../hooks/useScrollMotion";
import type { NavigateFunction, Project } from "../types";
import Clip from "./Clip";
import { LINKEDIN_URL } from "./NextStepCard";
import { fullMedia, lineup, pitches, SURF_LINEUP } from "./pitches";
import { SoundKey } from "./TopKeys";
import { playSound } from "./sound";

interface OnFlowProps {
  /** True once a page opens: the reel gets out of the camera's way. */
  away: boolean;
  onNavigate: NavigateFunction;
  onOpenProject: (project: Project) => void;
}

const reel = lineup(SURF_LINEUP);
const CHANNEL_MS = 7600;

/** The set is already on in the room. Scroll: the reel, who he is, how to reach him. */
export default function OnFlow({ away, onNavigate, onOpenProject }: OnFlowProps) {
  const reduceMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [reelVisible, setReelVisible] = useState(true);
  const [held, setHeld] = useState(false);
  const project = reel[index];
  const pitch = pitches[project.id];
  useScrollMotion(rootRef, "on");

  // The reel changes channel by itself until someone takes over.
  useEffect(() => {
    if (away || held || reduceMotion || !reelVisible) return;
    const timer = window.setTimeout(() => setIndex((value) => (value + 1) % reel.length), CHANNEL_MS);
    return () => window.clearTimeout(timer);
  }, [away, held, index, reduceMotion, reelVisible]);

  // The room dims as the page moves on to reading.
  useEffect(() => {
    const page = pageRef.current;
    if (!page) return;
    function update() {
      const progress = Math.min(1, page!.scrollTop / (page!.clientHeight * 0.7));
      rootRef.current?.style.setProperty("--read", progress.toFixed(3));
      setReelVisible(progress < 1);
    }
    page.addEventListener("scroll", update, { passive: true });
    return () => page.removeEventListener("scroll", update);
  }, []);

  function tune(next: number) {
    playSound("static");
    setHeld(true);
    setIndex((next + reel.length) % reel.length);
  }

  return (
    <div ref={rootRef} className={"on-flow" + (away ? " is-away" : "")} inert={away}>
      <div className="on-flow__dim" aria-hidden="true" />
      <div ref={pageRef} className="crt-page on-flow__page" tabIndex={-1}>
        <main>
          <section className="on-reel">
            <div className="on-reel__name">
              <h1>Ericsen Semedo</h1>
              <p>Software &amp; game developer</p>
            </div>
            <div className="on-reel__set">
              <div className="cabinet">
                <button type="button" className="cabinet__glass" onClick={() => onOpenProject(project)} aria-label={`See ${project.title}`}>
                  <Clip key={project.id} media={fullMedia(project)} label="" active={!away && reelVisible} className="absolute inset-0" />
                  {!reduceMotion && <ChannelFlip flipKey={project.id} number={`2-${index + 1}`} title={project.title} osdClassName="on-reel__osd" />}
                </button>
              </div>
            </div>
            <div className="on-reel__about">
              <div aria-live="off">
                <h2>{project.title}</h2>
                <p>{pitch.what}</p>
              </div>
              <div className="on-reel__actions">
                <CRTButton className="min-h-12" onClick={() => onOpenProject(project)}>See the project</CRTButton>
                <CRTButton variant="secondary" className="min-h-12" onClick={() => onNavigate("portfolio")}>All projects</CRTButton>
                <button type="button" className="on-reel__step" aria-label="Previous channel" onClick={() => tune(index - 1)}>‹</button>
                <button type="button" className="on-reel__step" aria-label="Next channel" onClick={() => tune(index + 1)}>›</button>
              </div>
            </div>
          </section>

          <section className="on-who">
            <h2 data-enter="heading">I build software, websites and games.</h2>
            <dl>
              <div data-enter="copy"><dt>2026</dt><dd>Data engineering training at Revature</dd></div>
              <div data-enter="copy"><dt>2025</dt><dd>Infrastructure engineer at PixelMux</dd></div>
              <div data-enter="copy"><dt>2025</dt><dd>B.A. in Computer Science, University of Rhode Island</dd></div>
            </dl>
            <CRTButton data-enter="copy" variant="secondary" className="min-h-12" onClick={() => onNavigate("home")}>Read my full profile</CRTButton>
          </section>

          <section className="on-reach">
            <h2 data-enter="heading">Let's talk</h2>
            <div data-enter="copy" className="on-reach__ways">
              <CRTActionLink href={LINKEDIN_URL} label="Message me on LinkedIn" description="Jobs and Roblox work" primary icon={<Icon name="message" />} />
              <CRTActionLink href="#/websites?start" onNavigate={() => onNavigate("start-project")} label="Hire me for a website" description="Custom sites for local businesses" icon={<Icon name="website" />} />
              <CRTActionLink href="https://github.com/EricsenSemedo" label="GitHub" description="Projects and code" icon={<Icon name="code" />} />
            </div>
          </section>
        </main>
      </div>
      <div className="on-flow__sound"><SoundKey /></div>
    </div>
  );
}

const ICONS = {
  message: "M4 5h16v11.5h-8.5L7.5 20v-3.5H4z",
  website: "M3.5 5h17v14h-17zM3.5 9h17M6 7h.01M8.5 7h.01",
  code: "m8.5 7-5 5 5 5M15.5 7l5 5-5 5",
};

function Icon({ name }: { name: keyof typeof ICONS }) {
  return <svg viewBox="0 0 24 24" className="h-6 w-6 fill-none stroke-current" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>;
}
