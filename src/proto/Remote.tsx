import { useState } from "react";
import type { ScreenChannelId } from "../data/channels";
import type { NavigateFunction } from "../types";
import { REMOTE_CHANNELS } from "./remoteChannels";
import { playSound } from "./sound";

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
