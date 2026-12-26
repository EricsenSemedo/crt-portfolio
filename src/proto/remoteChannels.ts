import type { ScreenChannelId } from "../data/channels";

export const REMOTE_CHANNELS: { id: ScreenChannelId; number: string; title: string; path: string }[] = [
  { id: "home", number: "1", title: "Profile", path: "M12 12.2a3.9 3.9 0 1 0 0-7.8 3.9 3.9 0 0 0 0 7.8ZM4.6 20c.6-3.6 3.5-5.6 7.4-5.6s6.8 2 7.4 5.6" },
  { id: "portfolio", number: "2", title: "Projects", path: "M3.5 5h17v11.5h-17zM8.5 20h7M10.2 8.3l4.3 2.5-4.3 2.5z" },
  { id: "websites", number: "3", title: "Websites", path: "M3.5 5h17v14h-17zM3.5 9h17M6 7h.01M8.5 7h.01" },
  { id: "contact", number: "4", title: "Contact", path: "M4 5h16v11.5h-8.5L7.5 20v-3.5H4z" },
];
