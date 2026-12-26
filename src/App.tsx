import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { HashRouter, Navigate } from "react-router";
import usePortfolioNavigation from "./hooks/usePortfolioNavigation";
import crtLensMatte from "./assets/crt-lens-matte.svg";
import CRTLoadingScreen from "./components/CRTLoadingScreen";
import TVZoomOverlay from "./components/TVZoomOverlay";
import { roomChannel, type PortfolioChannelId, type ScreenChannelId } from "./data/channels";
import Contact from "./pages/Contact";
import Home from "./pages/Home";
import Portfolio from "./pages/Portfolio";
import Websites from "./pages/Websites";
import ProtoPortfolio from "./proto/ProtoPortfolio";
import ProtoSwitcher from "./proto/ProtoSwitcher";
import Remote from "./proto/Remote";
import { REMOTE_CHANNELS } from "./proto/remoteChannels";
import OnFlow from "./proto/OnFlow";
import WhoPicker from "./proto/WhoPicker";
import NextStepCard from "./proto/NextStepCard";
import type { NextStep } from "./proto/pitches";
import { useVariant } from "./proto/variant";
import "./proto/proto.css";
import type { NavigateFunction } from "./types";

const AssetViewer = lazy(() => import("./pages/AssetViewer"));
const ThreeCRTStage = lazy(() => import("./components/ThreeCRTStage"));

/**
 * App - Main application component for CRT Portfolio
 */

export default function App() {
  if (window.location.pathname.endsWith("/assets")) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-crt-base" />}>
        <AssetViewer />
      </Suspense>
    );
  }

  return <HashRouter><PortfolioApp /></HashRouter>;
}

// On the remote, Websites is a channel like the others, so it sits before Contact.
const REMOTE_NUMBERS = Object.fromEntries(REMOTE_CHANNELS.map((item) => [item.id, item.number.padStart(2, "0")]));

function PageEnding({ step, onNavigate }: { step: NextStep; onNavigate: NavigateFunction }) {
  return <NextStepCard step={step} onNavigate={onNavigate} className="page-ending" />;
}

function PortfolioApp() {
  const { channel, project, audience, redirectTo, startProject, navigateToTV, openProject, closeProject, closeTV } = usePortfolioNavigation();
  // A shared link opens its page straight away; the room loads behind it and is waiting at that
  // set, so closing the page still pulls back to the room.
  const { format, flow } = useVariant();
  const hasRemote = flow === "remote";
  const [justLooking, setJustLooking] = useState(false);
  const newProjects = format !== "now" || Boolean(audience);
  const [selectedId, setSelectedId] = useState<ScreenChannelId | null>(channel);
  const [sceneChannel, setSceneChannel] = useState<PortfolioChannelId | null>(roomChannel(channel));
  const [phase, setPhase] = useState<"overview" | "ready" | "focusing" | "open" | "exiting">(channel ? "open" : "overview");
  const [screenEffectActive, setScreenEffectActive] = useState(false);
  const [stageMounted, setStageMounted] = useState(!channel && flow !== "on");
  const [roomReady, setRoomReady] = useState(false);
  const backgroundRef = useRef<HTMLDivElement>(null);
  const inRoom = !channel && !selectedId && (phase === "overview" || phase === "ready");
  const askWho = flow === "who" && inRoom && !justLooking;

  // Behind an open page the room waits until the page itself has loaded, so its pictures go first.
  useEffect(() => {
    if (stageMounted) return;
    // With the set already on, the photograph is the room until the first clip has loaded.
    if (phase !== "open" && (flow !== "on" || channel)) {
      setStageMounted(true);
      return;
    }
    let idle = 0;
    let timer = 0;
    function mountWhenIdle() {
      if (window.requestIdleCallback) idle = window.requestIdleCallback(() => setStageMounted(true), { timeout: 2000 });
      else timer = window.setTimeout(() => setStageMounted(true), 300);
    }
    if (document.readyState === "complete") mountWhenIdle();
    else window.addEventListener("load", mountWhenIdle, { once: true });
    return () => {
      window.removeEventListener("load", mountWhenIdle);
      if (idle) window.cancelIdleCallback(idle);
      window.clearTimeout(timer);
    };
  }, [channel, flow, phase, stageMounted]);

  // The URL chooses the destination; animation callbacks only advance its presentation.
  useEffect(() => {
    if (phase === "open" && channel && selectedId && selectedId !== channel) {
      // Already inside a set: flip channels on this screen. The camera stays put behind the page,
      // so closing still pulls back to the room.
      setSelectedId(channel);
    } else if (phase === "overview" && channel && !roomReady) {
      // A channel picked on the loading screen opens straight away; the room catches up behind it.
      setSelectedId(channel);
      setSceneChannel(roomChannel(channel));
      setPhase("open");
    } else if (phase === "open" && selectedId !== channel) {
      setScreenEffectActive(true);
      setSelectedId(null);
      setPhase("exiting");
    } else if (phase === "ready" && channel === "websites") {
      // No set to zoom into: the screen powers on over the room.
      setSelectedId(channel);
      setPhase("open");
    } else if (phase === "ready" && channel) {
      setScreenEffectActive(true);
      setSceneChannel(roomChannel(channel));
      setPhase("focusing");
    } else if (phase === "focusing" && sceneChannel !== roomChannel(channel)) {
      const nextScene = roomChannel(channel);
      setSceneChannel(nextScene);
      if (!nextScene) setPhase("overview");
    }
  }, [channel, phase, roomReady, sceneChannel, selectedId]);

  const handleOverviewComplete = useCallback(() => {
    setPhase("ready");
    setScreenEffectActive(false);
  }, []);
  const handleOverlayExitComplete = useCallback(() => {
    setSceneChannel(null);
    setPhase("overview");
  }, []);
  const handleRoomReady = useCallback(() => setRoomReady(true), []);
  const handleOverlayEnterComplete = useCallback(() => setScreenEffectActive(false), []);
  const handleRequestedFocusComplete = useCallback((id: PortfolioChannelId) => {
    if (id !== channel || selectedId === id) return;
    setScreenEffectActive(true);
    setSelectedId(id);
    setPhase("open");
  }, [channel, selectedId]);

  const byId: Record<string, React.ReactNode> = {
    home: <Home onNavigate={navigateToTV} ending={hasRemote ? <PageEnding step="hiring" onNavigate={navigateToTV} /> : undefined} />,
    portfolio: !newProjects ? <Portfolio onNavigate={navigateToTV} selectedProject={project} onOpenProject={openProject} onCloseProject={closeProject} /> : (
      <ProtoPortfolio
        format={format}
        flow={flow}
        audienceId={audience}
        onNavigate={navigateToTV}
        selectedProject={project}
        onOpenProject={openProject}
        onCloseProject={closeProject}
        onClose={closeTV}
      />
    ),
    contact: <Contact onNavigate={navigateToTV} forEveryone={flow !== "now"} hideBack={hasRemote} />,
    websites: <Websites onNavigate={navigateToTV} startProject={startProject} />,
  };

  return (
    <div className={"has-switcher relative min-h-screen overflow-hidden bg-crt-overlay" + (hasRemote ? " has-remote" : "") + (flow === "on" ? " is-on" : "")}>
      {redirectTo && <Navigate to={redirectTo} replace />}
      <div ref={backgroundRef}>
        {/* With the set already on, the room is only the backdrop. */}
        <div inert={flow === "on"}>{stageMounted ? (
          <Suspense fallback={<CRTLoadingScreen onOpen={navigateToTV} />}>
            <ThreeCRTStage
              onSelect={navigateToTV}
              requestedChannel={sceneChannel}
              quickTransition={phase === "overview" || phase === "focusing"}
              instantFocus={phase === "open"}
              screenEffectActive={screenEffectActive}
              paused={Boolean(selectedId) && !screenEffectActive}
              onOverviewComplete={handleOverviewComplete}
              onRequestedFocusComplete={handleRequestedFocusComplete}
              onReady={handleRoomReady}
            />
          </Suspense>
        ) : <CRTLoadingScreen />}</div>
        {flow === "on" && <OnFlow away={Boolean(channel)} onNavigate={navigateToTV} onOpenProject={openProject} />}
      </div>

      <TVZoomOverlay
        selectedItem={selectedId ? { id: selectedId } : null}
        onClose={closeTV}
        onExitComplete={handleOverlayExitComplete}
        onEnterComplete={handleOverlayEnterComplete}
        hideHeader={Boolean(project) || (selectedId === "portfolio" && newProjects)}
        hideHome={hasRemote}
        channelNumbers={hasRemote ? REMOTE_NUMBERS : undefined}
        backgroundRef={backgroundRef}
      >
        {selectedId ? byId[selectedId] ?? null : null}
      </TVZoomOverlay>

      {askWho && (
        <WhoPicker
          onPick={(id) => { window.location.hash = `#/for/${id}`; }}
          onLook={() => setJustLooking(true)}
          backgroundRef={backgroundRef}
        />
      )}
      {flow === "who" && inRoom && justLooking && (
        <button type="button" className="who-again" onClick={() => setJustLooking(false)}>Who's watching?</button>
      )}
      {hasRemote && <Remote channel={channel} onNavigate={navigateToTV} onPower={closeTV} />}
      <ProtoSwitcher />

      <div className="global-crt-overlay" aria-hidden="true">
        <div className="global-crt-overlay__gloom" />
        <div className="global-crt-overlay__scan-beam" />
        <img className="global-crt-overlay__vignette" src={crtLensMatte} alt="" />
      </div>
    </div>
  );
}
