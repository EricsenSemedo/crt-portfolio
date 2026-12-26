import type { RoomChoice } from "./roomChoice";

const ROOMS: Array<[RoomChoice, string]> = [["now", "Now"], ["photo", "Photo"], ["touch", "Photo first"]];

interface RoomSwitchProps {
  room: RoomChoice;
  onChange: (room: RoomChoice) => void;
}

/** Prototype only: flips between the three rooms without touching the address. */
export default function RoomSwitch({ room, onChange }: RoomSwitchProps) {
  return (
    <div className="fixed inset-x-0 bottom-3 z-30 mx-auto flex w-fit border border-crt-border bg-crt-overlay/80 font-mono text-xs" role="group" aria-label="Room version">
      {ROOMS.map(([id, label]) => (
        <button
          key={id}
          type="button"
          aria-pressed={room === id}
          onClick={() => onChange(id)}
          className={"min-h-9 cursor-pointer px-3 " + (room === id ? "bg-crt-accent text-crt-on-accent" : "text-crt-text-secondary hover:text-crt-text")}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
