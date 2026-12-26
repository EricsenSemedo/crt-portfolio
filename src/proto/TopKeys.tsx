import CRTIconButton from "../components/CRTIconButton";
import { setSoundEnabled, useSoundEnabled } from "./sound";

/** Back to the room, for pages that fill the set and have no title bar. */
export function HomeKey({ onClose }: { onClose?: () => void }) {
  return (
    <CRTIconButton onClick={onClose} variant="accent" className="h-12 px-4" label="Home: back to the TV room" text="Home">
      <svg className="h-5 w-5 fill-current" viewBox="0 0 24 24">
        <path d="M12 2.7 2.5 10.5l1.3 1.6 1.2-1v9.4h5.5v-5.7h3v5.7H19v-9.4l1.2 1 1.3-1.6L12 2.7Z" />
      </svg>
    </CRTIconButton>
  );
}

export function SoundKey({ className = "" }: { className?: string }) {
  const enabled = useSoundEnabled();
  return (
    <button
      type="button"
      aria-pressed={enabled}
      aria-label={enabled ? "Turn TV sounds off" : "Turn TV sounds on"}
      onClick={() => setSoundEnabled(!enabled)}
      className={"grid h-12 w-12 place-items-center bg-black/55 text-crt-text transition-colors hover:bg-crt-text hover:text-[#111] focus-visible:outline-2 focus-visible:outline-crt-accent-text " + className}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5 fill-none stroke-current" strokeWidth="1.9" strokeLinecap="square" aria-hidden="true">
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
        {enabled ? <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.6 7.6 0 0 1 0 11" /> : <path d="m16 9.5 5 5m0-5-5 5" />}
      </svg>
    </button>
  );
}
