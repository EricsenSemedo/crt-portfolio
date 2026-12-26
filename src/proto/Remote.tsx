import { useState } from "react";
import type { ScreenChannelId } from "../data/channels";
import type { NavigateFunction } from "../types";
import { playSound } from "./sound";

export const REMOTE_CHANNELS: { id: ScreenChannelId; number: string; title: string; path: string }[] = [
  { id: "home", number: "1", title: "Profile", path: "M12 12.2a3.9 3.9 0 1 0 0-7.8 3.9 3.9 0 0 0 0 7.8ZM4.6 20c.6-3.6 3.5-5.6 7.4-5.6s6.8 2 7.4 5.6" },
  { id: "portfolio", number: "2", title: "Projects", path: "M3.5 5h17v11.5h-17zM8.5 20h7M10.2 8.3l4.3 2.5-4.3 2.5z" },
  { id: "websites", number: "3", title: "Websites", path: "M3.5 5h17v14h-17zM3.5 9h17M6 7h.01M8.5 7h.01" },
  { id: "contact", number: "4", title: "Contact", path: "M4 5h16v11.5h-8.5L7.5 20v-3.5H4z" },
];

interface RemoteProps {
  channel: ScreenChannelId | null;
  onNavigate: NavigateFunction;
  onPower: () => void;
}

/** One small TV remote that is always in reach: every channel is one press from every other. */
export default function Remote({ channel, onNavigate, onPower }: RemoteProps) {
  // Restarts the sender's blink on every press.
  const [presses, setPresses] = useState(0);

  function press(action: () => void) {
    setPresses((count) => count + 1);
    playSound("click");
    action();
  }

  return (
    <nav className="remote" aria-label="Channels" data-modal-companion>
      <span key={presses} className={"remote__sender" + (presses ? " is-sending" : "")} aria-hidden="true" />
      <button type="button" className="remote__power" aria-label={channel ? "Turn off: back to the TV room" : "You are in the TV room"} disabled={!channel} onClick={() => press(onPower)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5v8M7 6.7a7.5 7.5 0 1 0 10 0" /></svg>
        <span>{channel ? "Room" : "On"}</span>
      </button>
      <ul>
        {REMOTE_CHANNELS.map((item) => (
          <li key={item.id}>
            <button type="button" className="remote__key" aria-current={channel === item.id ? "page" : undefined} onClick={() => press(() => onNavigate(item.id))}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={item.path} /></svg>
              <span>{item.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
