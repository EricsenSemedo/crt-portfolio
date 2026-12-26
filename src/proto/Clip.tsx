import { useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import CRTScanlines from "../components/CRTScanlines";
import TVStatic from "../components/TVStatic";

interface ClipProps {
  /** null shows snow and "Off air". */
  media: { poster: string; clip?: string } | null;
  label: string;
  /** Plays only while true; the poster holds the picture otherwise. */
  active?: boolean;
  /** Plays only while most of it is on screen. */
  whenVisible?: boolean;
  pausable?: boolean;
  className?: string;
  position?: string;
}

// Where each clip was, so the same picture carries on when a page opens on it.
const clipTimes = new Map<string, number>();

/** Project footage: its first frame shows at once and the clip takes over when real frames arrive. */
export default function Clip({ media, label, active = true, whenVisible = false, pausable = false, className = "", position = "object-top" }: ClipProps) {
  const reduceMotion = useReducedMotion();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [held, setHeld] = useState<boolean | null>(null);
  const [visible, setVisible] = useState(!whenVisible);
  const clip = media?.clip;
  // Reduced motion starts paused; anyone can still press play.
  const shouldPlay = active && visible && !(held ?? Boolean(reduceMotion));

  useEffect(() => {
    const video = videoRef.current;
    if (!whenVisible || !video) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.5 });
    observer.observe(video);
    return () => observer.disconnect();
  }, [clip, whenVisible]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (shouldPlay) void video.play().catch(() => {});
    else video.pause();
  }, [clip, shouldPlay]);

  if (!media) {
    return (
      <div className={"overflow-hidden bg-black " + className} role="img" aria-label={`${label}: no footage yet`}>
        <TVStatic className="opacity-60" />
        <p className="absolute inset-0 m-auto h-fit w-fit border border-crt-border bg-crt-base/90 px-4 py-2 font-mono text-crt-text">Off air</p>
      </div>
    );
  }

  return (
    <div className={"overflow-hidden bg-crt-shell-screen " + className}>
      <img src={media.poster} alt={label} className={"absolute inset-0 h-full w-full object-cover " + position} />
      {clip && (
        <video
          key={clip}
          ref={videoRef}
          src={clip}
          muted
          loop
          playsInline
          preload={shouldPlay ? "auto" : "none"}
          aria-hidden="true"
          onLoadedMetadata={(event) => {
            const time = clipTimes.get(clip);
            if (time && time < event.currentTarget.duration) event.currentTarget.currentTime = time;
          }}
          onTimeUpdate={(event) => clipTimes.set(clip, event.currentTarget.currentTime)}
          onPlaying={() => setPlaying(true)}
          onEmptied={() => setPlaying(false)}
          className={"absolute inset-0 h-full w-full object-cover transition-opacity duration-150 " + position + (playing ? " opacity-100" : " opacity-0")}
        />
      )}
      <CRTScanlines opacity={0.1} lineHeight={3} lineSpacing={1} />
      {pausable && clip && (
        <button
          type="button"
          onClick={() => setHeld(shouldPlay)}
          aria-label={shouldPlay ? "Pause the clip" : "Play the clip"}
          className="absolute right-3 top-3 z-20 grid h-11 w-11 place-items-center bg-black/60 text-crt-text transition-colors hover:bg-crt-text hover:text-[#111] focus-visible:outline-2 focus-visible:outline-crt-accent-text"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
            <path d={shouldPlay ? "M7 5h4v14H7zM13 5h4v14h-4z" : "M8 5v14l11-7z"} />
          </svg>
        </button>
      )}
    </div>
  );
}
