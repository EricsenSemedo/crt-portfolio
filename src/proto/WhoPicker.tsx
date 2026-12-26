import { useReducedMotion } from "framer-motion";
import { useRef, useState, type RefObject } from "react";
import TVStatic from "../components/TVStatic";
import { useModalAccessibility } from "../hooks/useModalAccessibility";
import { audiences, type AudienceId } from "./audiences";
import Clip from "./Clip";
import { fullMedia, lineup } from "./pitches";
import { playSound } from "./sound";

interface WhoPickerProps {
  onPick: (id: AudienceId) => void;
  /** Sits back in the room. */
  onLook: () => void;
  backgroundRef: RefObject<HTMLElement | null>;
}

const SCREENS: { id: AudienceId; project: string }[] = [
  { id: "hiring", project: "pullworth" },
  { id: "website", project: "edgewood-remodeling" },
  { id: "roblox", project: "heros-quest" },
];

/** Like a streaming app's profile screen, on four small sets. Each one plays what it leads to. */
export default function WhoPicker({ onPick, onLook, backgroundRef }: WhoPickerProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const [activeId, setActiveId] = useState<string | null>(null);
  useModalAccessibility({ isOpen: true, dialogRef, backgroundRef, onClose: onLook, initialFocus: "dialog" });

  function light(id: string) {
    return {
      onPointerEnter: () => setActiveId(id),
      onPointerLeave: () => setActiveId((current) => (current === id ? null : current)),
      onFocus: () => setActiveId(id),
      onBlur: () => setActiveId((current) => (current === id ? null : current)),
    };
  }

  return (
    <div ref={dialogRef} className="who" role="dialog" aria-modal="true" aria-labelledby="who-title" tabIndex={-1}>
      <h1 id="who-title">Who's watching?</h1>
      <ul>
        {SCREENS.map(({ id, project }) => (
          <li key={id}>
            <button type="button" onClick={() => { playSound("static"); onPick(id); }} {...light(id)}>
              <span className="who__set">
                <Clip media={fullMedia(lineup([project])[0])} label="" active={activeId === id} className="absolute inset-0" />
                {!reduceMotion && <span className="who__snow"><TVStatic paused={activeId !== id} /></span>}
              </span>
              <span className="who__name">{audiences[id].name}</span>
            </button>
          </li>
        ))}
        <li>
          <button type="button" onClick={() => { playSound("click"); onLook(); }} {...light("look")}>
            <span className="who__set">
              <img src={`${import.meta.env.BASE_URL}room/overview-wide.jpg`} alt="" className="absolute inset-0 h-full w-full object-cover" />
              {!reduceMotion && <span className="who__snow"><TVStatic paused={activeId !== "look"} /></span>}
            </span>
            <span className="who__name">Just looking</span>
          </button>
        </li>
      </ul>
    </div>
  );
}
