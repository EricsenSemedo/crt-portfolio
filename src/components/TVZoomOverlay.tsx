import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { SCREEN_CHANNELS, type ScreenChannelId } from "../data/channels";
import { useModalAccessibility } from "../hooks/useModalAccessibility";
import useScrollMotion from "../hooks/useScrollMotion";
import ChannelFlip from "./ChannelFlip";
import Navbar from "./Navbar";
import TVStatic from "./TVStatic";

interface SelectedItem {
  id: ScreenChannelId;
}

interface TVZoomOverlayProps {
  selectedItem: SelectedItem | null;
  onClose?: () => void;
  onExitComplete?: () => void;
  onEnterComplete?: () => void;
  hideHeader?: boolean;
  /** The remote brings its own way back to the room. */
  hideHome?: boolean;
  channelNumbers?: Record<string, string>;
  children?: ReactNode;
  backgroundRef?: RefObject<HTMLElement | null>;
}

/** The set tunes in through snow as it warms up, and fizzles back into it on the way out. */
function TuneInSnow() {
  const isPresent = useIsPresent();
  const [settled, setSettled] = useState(false);
  return (
    <motion.div
      className="pointer-events-none absolute inset-0 z-50"
      initial={{ opacity: 0.85 }}
      animate={{ opacity: 0 }}
      exit={{ opacity: 0.85, transition: { duration: 0.12, ease: "easeIn" } }}
      transition={{ delay: 0.1, duration: 0.3, ease: "easeOut" }}
      onAnimationComplete={() => { if (isPresent) setSettled(true); }}
      aria-hidden="true"
    >
      <TVStatic paused={isPresent && settled} />
    </motion.div>
  );
}

/**
 * TVZoomOverlay - True full-screen overlay that displays TV content with CRT effects.
 * Uses theme tokens for background, glow, and noise colors.
 */
export default function TVZoomOverlay({
  selectedItem,
  onClose,
  onExitComplete,
  onEnterComplete,
  hideHeader = false,
  hideHome = false,
  channelNumbers,
  children,
  backgroundRef,
}: TVZoomOverlayProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const selectedId = selectedItem?.id;
  const enterDelay = reduceMotion ? 20 : 460;

  useScrollMotion(dialogRef, selectedId, enterDelay);

  useEffect(() => {
    if (!selectedId) return;
    const timer = window.setTimeout(() => onEnterComplete?.(), enterDelay);
    return () => window.clearTimeout(timer);
  }, [enterDelay, onEnterComplete, selectedId]);

  useModalAccessibility({
    isOpen: Boolean(selectedItem),
    dialogRef,
    backgroundRef,
    onClose,
    initialFocus: "dialog",
  });

  // Hand focus to the page scroller so arrow keys and Page Down read the channel.
  useEffect(() => {
    if (!selectedId) return;
    const frame = window.requestAnimationFrame(() => {
      dialogRef.current?.querySelector<HTMLElement>(".crt-page")?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [selectedId]);

  return (
    <AnimatePresence onExitComplete={onExitComplete}>
      {selectedItem && (
        <motion.div
          ref={dialogRef}
          className="fixed inset-0 z-40 flex items-center justify-center"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby={hideHeader ? undefined : "tv-overlay-title"}
          aria-label={hideHeader ? SCREEN_CHANNELS[selectedItem.id].title : undefined}
          tabIndex={-1}
        >
          {/* The room dims behind the set; the power line stays at full brightness above it. */}
          <motion.div
            className="absolute inset-0"
            style={{ backgroundColor: "rgb(var(--crt-bg-overlay) / 0.6)" }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: reduceMotion ? 0.01 : 0.24, ease: "easeOut" }}
            exit={{ opacity: 0, transition: { duration: reduceMotion ? 0.01 : 0.32, ease: "easeIn" } }}
            aria-hidden="true"
          />
          {/* Full-screen content container with CRT effects */}
          <motion.div
            className="crt-screen-frame relative h-full w-full overflow-hidden bg-crt-base"
            onClick={(e) => e.stopPropagation()}
            style={{ transformOrigin: "center" }}
            initial={reduceMotion
              ? { opacity: 0 }
              : { scaleX: 0.08, scaleY: 0.008, opacity: 0, filter: "brightness(3) blur(3px)" }}
            animate={reduceMotion ? { opacity: 1 } : {
              scaleX: [0.08, 1, 1],
              scaleY: [0.008, 0.018, 1],
              opacity: [0, 1, 1],
              filter: ["brightness(3) blur(3px)", "brightness(2.2) blur(1px)", "brightness(1) blur(0px)"],
            }}
            transition={reduceMotion
              ? { duration: 0.01 }
              : { duration: 0.42, times: [0, 0.34, 1], ease: [0.22, 1, 0.36, 1] }}
            exit={reduceMotion ? { opacity: 0 } : {
              scaleX: [1, 1, 0.08],
              scaleY: [1, 0.014, 0.005],
              opacity: [1, 1, 0],
              filter: ["brightness(1) blur(0px)", "brightness(2.4) blur(1px)", "brightness(3) blur(3px)"],
              transition: { duration: 0.32, times: [0, 0.72, 1], ease: [0.55, 0, 1, 0.45] },
            }}
          >
            {/* Content */}
            <motion.div
              className="relative w-full h-full"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduceMotion ? 0.01 : 0.2 }}
            >
                <div className="absolute inset-0">
                  <AnimatePresence initial={false}>
                    <motion.div
                      key={selectedItem.id}
                      className="absolute inset-0"
                      // The new picture rolls into vertical hold under the snow; transform and opacity only.
                      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: "-4%", scaleY: 1.06 }}
                      animate={{ opacity: 1, y: "0%", scaleY: 1 }}
                      exit={reduceMotion
                        ? { opacity: 0, transition: { duration: 0.01 } }
                        : { opacity: 0, scaleY: 0.97, transition: { duration: 0.1, ease: "easeIn" } }}
                      transition={reduceMotion
                        ? { duration: 0.01 }
                        : { delay: 0.12, duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                    >
                      {!hideHeader && <Navbar title={SCREEN_CHANNELS[selectedItem.id].title} onClose={hideHome ? undefined : onClose} />}
                      <div className="absolute inset-0">{children}</div>
                    </motion.div>
                  </AnimatePresence>
                  {!reduceMotion && (
                    <>
                      <TuneInSnow />
                      <ChannelFlip
                        flipKey={selectedItem.id}
                        number={channelNumbers?.[selectedItem.id] ?? SCREEN_CHANNELS[selectedItem.id].number}
                        title={SCREEN_CHANNELS[selectedItem.id].title}
                      />
                    </>
                  )}
                </div>
              </motion.div>
            </motion.div>
          {!reduceMotion && (
            // The bright line the picture opens out of and collapses back into, as on the set in the room.
            <motion.div
              className="tv-power-line pointer-events-none absolute inset-x-0 top-1/2 z-50 h-[2px] -translate-y-1/2"
              initial={{ scaleX: 0.06, opacity: 1 }}
              animate={{ scaleX: [0.06, 1, 1], opacity: [1, 1, 0] }}
              transition={{ duration: 0.42, times: [0, 0.3, 0.45], ease: [0.22, 1, 0.36, 1] }}
              exit={{ scaleX: [1, 1, 0.06], opacity: [0, 1, 0], transition: { duration: 0.32, times: [0, 0.72, 1], ease: [0.55, 0, 1, 0.45] } }}
              aria-hidden="true"
            />
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
