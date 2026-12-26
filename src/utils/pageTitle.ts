import { SCREEN_CHANNELS, type ScreenChannelId } from "../data/channels";

const SITE_TITLE = "Ericsen Semedo | Software & Game Developer Portfolio";

/** The browser tab's title: the project or page that is open, or the site's own title in the room. */
export function pageTitle(channel: ScreenChannelId | null, projectTitle?: string) {
  const page = projectTitle ?? (channel ? SCREEN_CHANNELS[channel].title : null);
  return page ? `${page} | Ericsen Semedo` : SITE_TITLE;
}
