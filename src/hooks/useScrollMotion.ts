import Lenis from "lenis";
import { useEffect, useLayoutEffect, type RefObject } from "react";
import { getScrollRevealState, hasScrollableOverflow, shouldUseDesktopSmoothScroll } from "../utils/scrollMotion";

const SCROLL_SURFACE_SELECTOR = ".crt-page, [data-crt-scroll-container]";
const FRAME_MS = 1000 / 60;

function getEnvironment() {
  return {
    hasFinePointer: window.matchMedia("(pointer: fine)").matches,
    canHover: window.matchMedia("(hover: hover)").matches,
    maxTouchPoints: navigator.maxTouchPoints,
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    viewportWidth: window.innerWidth,
  };
}

function getSurfaceRows(surface: HTMLElement) {
  return [...surface.querySelectorAll<HTMLElement>(".crt-scroll-reveal")]
    .filter((row) => row.closest(SCROLL_SURFACE_SELECTOR) === surface);
}

function updateSurfaceRows(surface: HTMLElement, reducedMotion: boolean) {
  const surfaceRect = surface.getBoundingClientRect();
  const viewportHeight = surface.clientHeight;
  const revealDisabled = reducedMotion || !hasScrollableOverflow(surface.scrollHeight, viewportHeight);

  for (const row of getSurfaceRows(surface)) {
    const rowRect = row.getBoundingClientRect();
    const rowTop = rowRect.top - surfaceRect.top;
    const revealSize = row.dataset.crtRevealSize === "large-card" ? "large-card" : "row";
    const state = getScrollRevealState(rowTop, viewportHeight, revealDisabled, rowRect.height, revealSize);
    row.style.setProperty("--crt-reveal-opacity", state.opacity.toFixed(3));
    row.style.setProperty("--crt-reveal-blur", `${state.blur.toFixed(2)}px`);
    row.classList.toggle("is-crt-revealing", state.opacity > 0 && state.opacity < 1);
  }
}

const ENTER_LINE = 0.96;
const MAX_STAGGER_STEPS = 4;
const STAGGER_MS = 55;
// Above this speed (px/ms) content is passing by, as in a jump link; it appears at once instead of
// leaving empty frames on screen while the page flies past.
const FAST_SCROLL_SPEED = 2.4;
const lastScrollBySurface = new WeakMap<HTMLElement, { top: number; time: number }>();

function isScrollingFast(surface: HTMLElement) {
  const now = performance.now();
  const last = lastScrollBySurface.get(surface);
  lastScrollBySurface.set(surface, { top: surface.scrollTop, time: now });
  if (!last || now === last.time) return false;
  return Math.abs(surface.scrollTop - last.top) / (now - last.time) > FAST_SCROLL_SPEED;
}

/**
 * Entrances replay in both directions: anything that drops fully below the screen
 * re-arms, so it plays again on the way back down. Nothing above the fold re-hides.
 */
function updateSurfaceEntrances(surface: HTMLElement, reducedMotion: boolean) {
  const surfaceRect = surface.getBoundingClientRect();
  const viewportHeight = surface.clientHeight;
  const entering: HTMLElement[] = [];
  const fast = isScrollingFast(surface);

  for (const element of surface.querySelectorAll<HTMLElement>("[data-enter]")) {
    if (element.closest(SCROLL_SURFACE_SELECTOR) !== surface) continue;
    const rect = element.getBoundingClientRect();
    const top = rect.top - surfaceRect.top;
    const entered = element.classList.contains("is-entered");
    if (reducedMotion) {
      element.classList.add("is-entered");
    } else if (!entered && top < viewportHeight * ENTER_LINE && rect.bottom > surfaceRect.top) {
      entering.push(element);
    } else if (entered && top > viewportHeight) {
      element.classList.remove("is-entered");
    }
  }

  entering.forEach((element, index) => {
    element.style.setProperty("--crt-enter-delay", fast ? "0ms" : `${Math.min(index, MAX_STAGGER_STEPS) * STAGGER_MS}ms`);
    element.classList.toggle("is-entered-instant", fast);
    element.classList.add("is-entered");
  });

  // Screens drift slightly inside their bezels, scrubbed by scroll in both directions.
  // Measure every picture before writing any, so one scroll update forces a single layout.
  const offsets = [...surface.querySelectorAll<HTMLElement>(".crt-parallax")]
    .filter((image) => image.closest(SCROLL_SURFACE_SELECTOR) === surface)
    .map((image) => {
      const rect = image.getBoundingClientRect();
      const center = (rect.top + rect.height / 2 - surfaceRect.top) / viewportHeight;
      return [image, reducedMotion ? 0 : Math.max(-1.2, Math.min(1.2, (center - 0.5) * 2))] as const;
    });
  offsets.forEach(([image, offset]) => image.style.setProperty("--crt-parallax", offset.toFixed(3)));
}

export default function useScrollMotion(
  rootRef: RefObject<HTMLElement | null>,
  lifecycleKey: string | undefined,
  initializationDelay = 0,
) {
  // Arm entrances before the first paint so content waits for the screen to finish powering on.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !lifecycleKey || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    root.classList.add("crt-enter-ready");
    return () => root.classList.remove("crt-enter-ready");
  }, [lifecycleKey, rootRef]);

  useEffect(() => {
    if (!rootRef.current || !lifecycleKey) return;
    const root: HTMLElement = rootRef.current;

    const lenisBySurface = new Map<HTMLElement, Lenis>();
    const nativeSurfaces = new Set<HTMLElement>();
    const observedLayoutBySurface = new Map<HTMLElement, Element[]>();
    let animationFrame: number | undefined;
    let resumingFrames = false;
    let rowUpdateFrame: number | undefined;
    let surfaceSyncFrame: number | undefined;
    let isDesktopSmooth = false;
    let reducedMotion = false;
    let started = false;

    function updateAllRows() {
      root.querySelectorAll<HTMLElement>(SCROLL_SURFACE_SELECTOR).forEach((surface) => {
        updateSurfaceRows(surface, reducedMotion);
        if (started) updateSurfaceEntrances(surface, reducedMotion);
      });
    }

    function requestRowUpdate() {
      if (rowUpdateFrame !== undefined) return;
      rowUpdateFrame = window.requestAnimationFrame(() => {
        rowUpdateFrame = undefined;
        updateAllRows();
      });
    }

    function addNativeSurface(surface: HTMLElement) {
      if (nativeSurfaces.has(surface)) return;
      surface.addEventListener("scroll", requestRowUpdate, { passive: true });
      nativeSurfaces.add(surface);
    }

    function removeNativeSurface(surface: HTMLElement) {
      surface.removeEventListener("scroll", requestRowUpdate);
      nativeSurfaces.delete(surface);
    }

    function createLenis(surface: HTMLElement) {
      const content = surface.firstElementChild;
      if (!(content instanceof HTMLElement)) return;

      const isRootSurface = surface.classList.contains("crt-page");
      const lenis = new Lenis({
        wrapper: surface,
        content,
        eventsTarget: surface,
        autoRaf: false,
        smoothWheel: true,
        syncTouch: false,
        lerp: 0.09,
        overscroll: false,
        // NOTE: Nested project channels own their wheel input, so the outer TV page must not consume the same gesture.
        prevent: isRootSurface
          ? (node) => Boolean(node.closest("[data-crt-scroll-container]"))
          : undefined,
      });
      lenis.on("scroll", requestRowUpdate);
      lenis.on("virtual-scroll", wakeFrames);
      lenisBySurface.set(surface, lenis);
    }

    const resizeObserver = new ResizeObserver(requestRowUpdate);

    function observeSurfaceLayout(surface: HTMLElement) {
      if (observedLayoutBySurface.has(surface)) return;
      const elements: Element[] = [surface];
      if (surface.firstElementChild) elements.push(surface.firstElementChild);
      elements.forEach((element) => resizeObserver.observe(element));
      observedLayoutBySurface.set(surface, elements);
    }

    function stopObservingSurfaceLayout(surface: HTMLElement) {
      observedLayoutBySurface.get(surface)?.forEach((element) => resizeObserver.unobserve(element));
      observedLayoutBySurface.delete(surface);
    }

    function syncSurfaces() {
      const surfaces = new Set(root.querySelectorAll<HTMLElement>(SCROLL_SURFACE_SELECTOR));

      for (const [surface, lenis] of lenisBySurface) {
        if (surfaces.has(surface) && isDesktopSmooth) continue;
        lenis.destroy();
        lenisBySurface.delete(surface);
      }

      for (const surface of [...nativeSurfaces]) {
        if (surfaces.has(surface) && !isDesktopSmooth) continue;
        removeNativeSurface(surface);
      }

      for (const surface of observedLayoutBySurface.keys()) {
        if (!surfaces.has(surface)) stopObservingSurfaceLayout(surface);
      }

      for (const surface of surfaces) {
        observeSurfaceLayout(surface);
        if (isDesktopSmooth) {
          if (!lenisBySurface.has(surface)) createLenis(surface);
        } else {
          addNativeSurface(surface);
        }
      }

      updateAllRows();
    }

    function configureInputMode() {
      const environment = getEnvironment();
      reducedMotion = environment.reducedMotion;
      isDesktopSmooth = shouldUseDesktopSmoothScroll(environment);
      syncSurfaces();
      if (!isDesktopSmooth && animationFrame !== undefined) {
        window.cancelAnimationFrame(animationFrame);
        animationFrame = undefined;
      }
    }

    // Lenis frames run only while a wheel scroll eases out; an idle page asks for none.
    // Wheel and touch input wakes them, before Lenis starts the ease.
    function wakeFrames() {
      if (!isDesktopSmooth || animationFrame !== undefined) return;
      resumingFrames = true;
      animationFrame = window.requestAnimationFrame(tick);
    }

    function tick(time: number) {
      let easing = false;
      for (const lenis of lenisBySurface.values()) {
        // Lenis times each step from its last frame; after a rest that gap would land the whole scroll at once.
        if (resumingFrames) lenis.time = time - FRAME_MS;
        lenis.raf(time);
        if (lenis.isScrolling === "smooth") easing = true;
      }
      resumingFrames = false;
      animationFrame = easing && isDesktopSmooth ? window.requestAnimationFrame(tick) : undefined;
    }

    const mutationObserver = new MutationObserver(() => {
      if (surfaceSyncFrame !== undefined) return;
      surfaceSyncFrame = window.requestAnimationFrame(() => {
        surfaceSyncFrame = undefined;
        syncSurfaces();
      });
    });

    const inputMediaQueries = [
      window.matchMedia("(pointer: fine)"),
      window.matchMedia("(hover: hover)"),
      window.matchMedia("(prefers-reduced-motion: reduce)"),
    ];

    function start() {
      started = true;
      configureInputMode();
      mutationObserver.observe(root, { childList: true, subtree: true });
      window.addEventListener("resize", configureInputMode, { passive: true });
      inputMediaQueries.forEach((query) => query.addEventListener("change", configureInputMode));
    }

    const startTimer = initializationDelay > 0
      ? window.setTimeout(start, initializationDelay)
      : undefined;
    if (startTimer === undefined) start();

    return () => {
      if (startTimer !== undefined) window.clearTimeout(startTimer);
      mutationObserver.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener("resize", configureInputMode);
      inputMediaQueries.forEach((query) => query.removeEventListener("change", configureInputMode));
      if (animationFrame !== undefined) window.cancelAnimationFrame(animationFrame);
      if (rowUpdateFrame !== undefined) window.cancelAnimationFrame(rowUpdateFrame);
      if (surfaceSyncFrame !== undefined) window.cancelAnimationFrame(surfaceSyncFrame);
      for (const lenis of lenisBySurface.values()) lenis.destroy();
      for (const surface of nativeSurfaces) surface.removeEventListener("scroll", requestRowUpdate);
    };
  }, [initializationDelay, lifecycleKey, rootRef]);
}
