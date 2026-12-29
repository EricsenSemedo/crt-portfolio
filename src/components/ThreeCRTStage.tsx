import { useCallback, useEffect, useRef, useState } from "react";
import { PORTFOLIO_CHANNEL_LIST, type PortfolioChannelId } from "../data/channels";
import {
  createPortfolioScene,
  type PortfolioSceneController,
} from "../three/createPortfolioScene";
import CRTLoadingScreen from "./CRTLoadingScreen";
import "./ThreeCRTStage.css";

interface ThreeCRTStageProps {
  onSelect: (id: PortfolioChannelId) => void;
  requestedChannel?: PortfolioChannelId | null;
  quickTransition?: boolean;
  /** The page already covers the room: land on the set at once, with no zoom or effect. */
  instantFocus?: boolean;
  screenEffectActive?: boolean;
  onRequestedFocusComplete?: (id: PortfolioChannelId) => void;
  onOverviewComplete?: () => void;
  /** The room is live (or has given way to the plain fallback). */
  onReady?: () => void;
  paused?: boolean;
}

export default function ThreeCRTStage({
  onSelect,
  requestedChannel = null,
  quickTransition = false,
  instantFocus = false,
  screenEffectActive = false,
  onRequestedFocusComplete,
  onOverviewComplete,
  onReady,
  paused = false,
}: ThreeCRTStageProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<PortfolioSceneController | null>(null);
  const selectingRef = useRef(false);
  // A TV picked while the camera is still returning to the room runs once it arrives.
  const resettingRef = useRef(false);
  const pendingSelectRef = useRef<PortfolioChannelId | null>(null);
  const selectChannelRef = useRef<(id: PortfolioChannelId) => void>(() => {});
  const focusRequestRef = useRef(0);
  const focusedRef = useRef<PortfolioChannelId | null>(null);
  const pointerGestureRef = useRef<{ id: number; x: number; y: number; lastX: number; lastY: number; time: number; moved: boolean; ball: "none" | "pressed" | "held" } | null>(null);
  const suppressClickRef = useRef(false);
  const pausedRef = useRef(paused);
  const syncLoopRef = useRef<(() => void) | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState({ settled: 0, total: 0 });
  const [slowLoading, setSlowLoading] = useState(false);
  const [loaderFaded, setLoaderFaded] = useState(false);
  const handleLoaderFaded = useCallback(() => setLoaderFaded(true), []);
  const onReadyRef = useRef(onReady);
  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);
  const [shotResult, setShotResult] = useState("");
  const [holdingBall, setHoldingBall] = useState(false);
  const showFallbackRef = useRef<(() => void) | null>(null);
  const [hovered, setHovered] = useState<PortfolioChannelId | "basketball" | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let active = true;
    let controller: PortfolioSceneController;
    try {
      controller = createPortfolioScene({
        onLoadingProgress: (progress) => { if (active) setLoading(progress); },
      });
    } catch {
      setUnavailable(true);
      setReady(true);
      return;
    }
    sceneRef.current = controller;
    mount.appendChild(controller.canvas);

    const resizeObserver = new ResizeObserver(() => {
      controller.resize(mount.clientWidth, mount.clientHeight);
    });
    resizeObserver.observe(mount);
    controller.resize(mount.clientWidth, mount.clientHeight);

    let frame = 0;
    let sceneReady = false;
    function draw(time: number) {
      controller.render(time);
      frame = requestAnimationFrame(draw);
    }

    function handleVisibilityChange() {
      cancelAnimationFrame(frame);
      if (sceneReady && !document.hidden && !pausedRef.current && sceneRef.current === controller) frame = requestAnimationFrame(draw);
    }

    function showFallback() {
      if (sceneRef.current !== controller) return;
      cancelAnimationFrame(frame);
      window.clearTimeout(slowTimer);
      sceneRef.current = null;
      resizeObserver.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      controller.canvas.removeEventListener("webglcontextlost", handleContextLost);
      syncLoopRef.current = null;
      showFallbackRef.current = null;
      controller.dispose();
      selectingRef.current = false;
      resettingRef.current = false;
      setUnavailable(true);
      setReady(true);
    }
    function handleContextLost(event: Event) {
      event.preventDefault();
      showFallback();
    }
    showFallbackRef.current = showFallback;
    controller.canvas.addEventListener("webglcontextlost", handleContextLost);
    syncLoopRef.current = handleVisibilityChange;
    document.addEventListener("visibilitychange", handleVisibilityChange);
    handleVisibilityChange();
    const slowTimer = window.setTimeout(() => { if (active) setSlowLoading(true); }, 10_000);
    void controller.ready.then(() => {
      if (active && sceneRef.current === controller) {
        window.clearTimeout(slowTimer);
        sceneReady = true;
        handleVisibilityChange();
        setReady(true);
      }
    }).catch(() => { if (active) showFallback(); });

    return () => {
      active = false;
      window.clearTimeout(slowTimer);
      showFallbackRef.current = null;
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      resizeObserver.disconnect();
      controller.canvas.removeEventListener("webglcontextlost", handleContextLost);
      controller.dispose();
      sceneRef.current = null;
      syncLoopRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (ready) onReadyRef.current?.();
  }, [ready]);

  useEffect(() => {
    pausedRef.current = paused;
    syncLoopRef.current?.();
  }, [paused]);

  useEffect(() => {
    sceneRef.current?.setScreenEffectActive(screenEffectActive);
  }, [screenEffectActive]);

  // Speed is read when a request starts. A new callback or speed alone must not restart
  // the camera: the App re-renders between a click and its matching request, and a restart replays the zoom.
  const requestOptionsRef = useRef({ quickTransition, instantFocus, onRequestedFocusComplete, onOverviewComplete });
  useEffect(() => {
    requestOptionsRef.current = { quickTransition, instantFocus, onRequestedFocusComplete, onOverviewComplete };
  }, [instantFocus, onOverviewComplete, onRequestedFocusComplete, quickTransition]);

  useEffect(() => {
    if (!ready) return;
    const { quickTransition, instantFocus } = requestOptionsRef.current;
    // Completions go to the latest callbacks, which know the latest route.
    const onRequestedFocusComplete = (id: PortfolioChannelId) => requestOptionsRef.current.onRequestedFocusComplete?.(id);
    const onOverviewComplete = () => requestOptionsRef.current.onOverviewComplete?.();
    const controller = sceneRef.current;
    const request = ++focusRequestRef.current;
    const isCurrent = () => sceneRef.current === controller && focusRequestRef.current === request;
    if (unavailable) {
      if (requestedChannel) onRequestedFocusComplete(requestedChannel);
      else onOverviewComplete();
      return;
    }
    if (!requestedChannel) {
      selectingRef.current = true;
      resettingRef.current = true;
      focusedRef.current = null;
      void controller
        ?.reset(window.matchMedia("(prefers-reduced-motion: reduce)").matches, quickTransition)
        .then(() => {
          if (!isCurrent()) return;
          selectingRef.current = false;
          resettingRef.current = false;
          onOverviewComplete();
          const pending = pendingSelectRef.current;
          pendingSelectRef.current = null;
          if (pending) selectChannelRef.current(pending);
        });
      return;
    }
    if (focusedRef.current === requestedChannel) {
      onRequestedFocusComplete(requestedChannel);
      return;
    }
    selectingRef.current = true;
    resettingRef.current = false;
    pendingSelectRef.current = null;
    focusedRef.current = null;
    const reducedMotion = instantFocus || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    void controller
      ?.focus(requestedChannel, reducedMotion, quickTransition)
      .then(() => isCurrent() ? controller.transitionScreen(requestedChannel, reducedMotion) : "cancelled")
      .then((result) => {
        if (!isCurrent()) return;
        if (result !== "completed") {
          selectingRef.current = false;
          return;
        }
        focusedRef.current = requestedChannel;
        selectingRef.current = false;
        onRequestedFocusComplete(requestedChannel);
      });
  }, [ready, requestedChannel, unavailable]);

  async function selectChannel(id: PortfolioChannelId) {
    const controller = sceneRef.current;
    if (unavailable) {
      onSelect(id);
      return;
    }
    if (resettingRef.current) {
      pendingSelectRef.current = id;
      return;
    }
    if (!ready || !controller || selectingRef.current) return;
    const request = ++focusRequestRef.current;
    const isCurrent = () => sceneRef.current === controller && focusRequestRef.current === request;
    selectingRef.current = true;
    focusedRef.current = null;
    setHovered(null);
    controller.setHovered(null);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    await controller.focus(id, reducedMotion);
    if (!isCurrent()) return;
    const transitionResult = await controller.transitionScreen(id, reducedMotion);
    if (!isCurrent()) return;
    if (transitionResult !== "completed") {
      selectingRef.current = false;
      return;
    }
    focusedRef.current = id;
    selectingRef.current = false;
    onSelect(id);
  }

  selectChannelRef.current = (id) => void selectChannel(id);

  async function shootBall() {
    const controller = sceneRef.current;
    if (!controller || selectingRef.current) return;
    // Emptied first, so the same result twice in a row is still read out twice.
    setShotResult("");
    const shot = await controller.shootBall();
    if (!shot || sceneRef.current !== controller) return;
    setShotResult(!shot.made ? "Missed." : shot.streak > 1 ? `It's in. ${shot.streak} in a row.` : "It's in.");
  }

  function endGesture(event: React.PointerEvent<HTMLDivElement>, thrown: boolean) {
    const gesture = pointerGestureRef.current;
    if (gesture?.id !== event.pointerId) return null;
    pointerGestureRef.current = null;
    if (gesture.ball === "held") {
      if (thrown) sceneRef.current?.releaseBall();
      else sceneRef.current?.dropBall();
      setHoldingBall(false);
    }
    return gesture;
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const gesture = pointerGestureRef.current;
    // While the ball is held, one pointer aims it and nothing else turns the room.
    if (gesture?.ball === "held") {
      if (gesture.id === event.pointerId) sceneRef.current?.moveBall(event.clientX, event.clientY, event.timeStamp);
      return;
    }
    if (gesture?.id === event.pointerId) {
      if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 10) gesture.moved = true;
      if (gesture.moved && gesture.ball === "pressed") {
        const lifted = !selectingRef.current && sceneRef.current?.pickUpBall(gesture.x, gesture.y, gesture.time);
        gesture.ball = lifted ? "held" : "none";
        if (lifted) {
          // The drag may run off the edge of the screen and still end in a throw.
          event.currentTarget.setPointerCapture?.(event.pointerId);
          sceneRef.current?.moveBall(event.clientX, event.clientY, event.timeStamp);
          sceneRef.current?.setHovered(null);
          setHoldingBall(true);
          return;
        }
      }
      // Touch looks around by dragging. So does the mouse for reduced motion, where it no longer leads.
      const drags = event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (gesture.moved && drags && !selectingRef.current) {
        sceneRef.current?.lookBy(event.clientX - gesture.lastX, event.clientY - gesture.lastY);
      }
      gesture.lastX = event.clientX;
      gesture.lastY = event.clientY;
    }
    if (event.pointerType === "mouse" && !selectingRef.current) {
      const bounds = event.currentTarget.getBoundingClientRect();
      sceneRef.current?.lookToward(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        1 - ((event.clientY - bounds.top) / bounds.height) * 2,
      );
    }
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    if (selectingRef.current) return;
    const next = sceneRef.current?.pick(event.clientX, event.clientY) ?? null;
    if (next !== hovered) {
      setHovered(next);
      sceneRef.current?.setHovered(next === "basketball" ? null : next);
    }
  }

  return (
    <main className={"three-stage" + (unavailable ? " is-unavailable" : "")} aria-label="Ericsen Semedo portfolio channels">
      <div
        ref={mountRef}
        className={"three-stage__canvas " + (holdingBall ? "is-holding" : hovered ? "is-hovering" : "")}
        onPointerDown={(event) => {
          // A second finger does not take over a throw.
          if (pointerGestureRef.current?.ball === "held") return;
          suppressClickRef.current = false;
          const onBall = event.button === 0 && !selectingRef.current
            && sceneRef.current?.pick(event.clientX, event.clientY) === "basketball";
          pointerGestureRef.current = {
            id: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY,
            time: event.timeStamp, moved: false, ball: onBall ? "pressed" : "none",
          };
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => {
          const gesture = endGesture(event, true);
          if (gesture) suppressClickRef.current = gesture.moved;
        }}
        onPointerCancel={(event) => endGesture(event, false)}
        onPointerLeave={(event) => {
          // A mouse leaving lets the view it was leading settle back. A view turned by a drag (touch,
          // or the mouse under reduced motion) stays where it was turned.
          if (event.pointerType === "mouse") sceneRef.current?.lookToward(0, 0);
          setHovered(null);
          sceneRef.current?.setHovered(null);
        }}
        onClick={(event) => {
          if (suppressClickRef.current) {
            suppressClickRef.current = false;
            return;
          }
          const result = sceneRef.current?.activateAt(event.clientX, event.clientY);
          if (result && result !== "basketball") void selectChannel(result);
        }}
        aria-hidden="true"
      />

      {unavailable && <p className="three-stage__fallback" role="status">3D view unavailable. Choose a section below.</p>}
      <nav id="channels" className="three-stage__channels" aria-label="Portfolio sections" inert={!ready}>
        {PORTFOLIO_CHANNEL_LIST.map((channel) => (
          <button
            key={channel.id}
            type="button"
            onMouseEnter={() => {
              setHovered(channel.id);
              sceneRef.current?.setHovered(channel.id);
            }}
            onMouseLeave={() => {
              setHovered(null);
              sceneRef.current?.setHovered(null);
            }}
            onFocus={() => sceneRef.current?.setHovered(channel.id)}
            onBlur={() => sceneRef.current?.setHovered(null)}
            onClick={() => void selectChannel(channel.id)}
          >
            <span>{channel.number}</span>{channel.title}
          </button>
        ))}
      </nav>
      {!unavailable && (
        <button type="button" className="three-stage__shoot" inert={!ready} onClick={() => void shootBall()}>
          Shoot the ball
        </button>
      )}
      <p className="sr-only" aria-live="polite">{shotResult}</p>

      {!loaderFaded && (
        <CRTLoadingScreen
          {...loading}
          ready={ready}
          onFaded={handleLoaderFaded}
          onOpen={onSelect}
          onSkip={slowLoading ? () => showFallbackRef.current?.() : undefined}
        />
      )}
    </main>
  );
}
