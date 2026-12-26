import { useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { projectScreen } from "../../data/browse";
import useOnScreen from "../../hooks/useOnScreen";
import type { Project } from "../../types";
import CRTScanlines from "../CRTScanlines";
import TVStatic from "../TVStatic";

interface ProjectScreenProps {
  project: Project;
  /** Plays the clip while it is on screen; the poster holds the picture until real frames arrive. */
  active: boolean;
  /** Leaves the poster until it is near the screen. */
  lazy?: boolean;
  className?: string;
}

/** A project's picture, filling the frame it sits in: its poster, its clip while active, or snow while it's off the air. */
export default function ProjectScreen({ project, active, lazy = false, className = "" }: ProjectScreenProps) {
  const media = projectScreen(project);
  const reduceMotion = useReducedMotion();
  const frameRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const onScreen = useOnScreen(frameRef);
  const [playing, setPlaying] = useState(false);
  const cuts = media?.cuts;
  const position = media?.centered ? "object-center" : "object-top";
  const shouldPlay = active && onScreen && !reduceMotion && Boolean(media?.clip);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (shouldPlay) void video.play().catch(() => {});
    else video.pause();
  }, [shouldPlay]);

  // Plays only the listed parts, in order, and goes round again. Checked every frame, because
  // timeupdate comes too rarely to stop before the part that was left out.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !cuts || !shouldPlay) return;
    let frame = 0;
    function check() {
      if (video!.readyState > 0 && !video!.seeking) {
        const time = video!.currentTime;
        // A seek may land a frame early.
        const current = cuts!.find((cut) => time >= cut.from - 0.05 && time < cut.to - 0.03);
        if (current) {
          video!.playbackRate = current.rate ?? 1;
        } else {
          const ended = cuts!.findIndex((cut) => time >= cut.to - 0.03 && time < cut.to + 0.4);
          video!.currentTime = cuts![(ended + 1) % cuts!.length].from;
          // The last part may run to the end of the file, which pauses the video.
          if (video!.paused) void video!.play().catch(() => {});
        }
      }
      frame = window.requestAnimationFrame(check);
    }
    frame = window.requestAnimationFrame(check);
    return () => window.cancelAnimationFrame(frame);
  }, [cuts, shouldPlay]);

  return (
    <div ref={frameRef} className={"absolute inset-0 overflow-hidden bg-crt-shell-screen " + className + (onScreen ? "" : " is-resting")}>
      {media ? (
        <>
          <img src={media.poster} alt="" loading={lazy ? "lazy" : "eager"} className={"absolute inset-0 h-full w-full object-cover " + position} />
          {media.clip && (
            <video
              ref={videoRef}
              src={media.clip}
              muted
              loop
              playsInline
              preload="none"
              aria-hidden="true"
              onLoadedMetadata={(event) => {
                if (cuts?.[0].from) event.currentTarget.currentTime = cuts[0].from;
              }}
              onPlaying={() => setPlaying(true)}
              className={"absolute inset-0 h-full w-full object-cover transition-opacity duration-150 " + position + (playing ? " opacity-100" : " opacity-0")}
            />
          )}
        </>
      ) : (
        <div className="absolute inset-0 bg-black">
          <TVStatic className="opacity-60" />
          <p className="absolute inset-0 m-auto h-fit w-fit border border-crt-border bg-crt-base/90 px-3 py-1.5 font-mono text-sm text-crt-text">Off air</p>
        </div>
      )}
      <CRTScanlines opacity={0.1} lineHeight={3} lineSpacing={1} />
    </div>
  );
}
