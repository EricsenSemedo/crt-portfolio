import { browseLineup } from "../data/browse";
import type { Project } from "../types";

// The short version of every project: what a visitor can take in at a glance. Each line is a
// shorter telling of the same project's words in data/projects.ts, checked line by line against main;
// nothing new is claimed here, and nothing is read off a screenshot.
export interface Beat {
  title: string;
  text: string;
  /** A file in public/projects/full, without its extension. Omit while a project is off the air. */
  media?: string;
  moving?: boolean;
}

export interface Pitch {
  /** What it is, in one plain line. */
  what: string;
  /** What Ericsen did, in one line. */
  did: string;
  /** One proof, short enough for a chip. */
  proof: string;
  problem: string;
  outcome: string;
  beats: Beat[];
}

/** A part of a clip worth watching, in seconds. */
export interface ClipCut {
  from: number;
  to: number;
  rate?: number;
}

export type NextStep = "website" | "roblox" | "hiring";

const FULL_ROOT = `${import.meta.env.BASE_URL}projects/full/`;

export const pitches: Record<string, Pitch> = {
  // Source: problem, solution and impact ("Live on the client's own domain since November 2026,
  // built from their own job photos and content"; "needed a current, professional replacement").
  "edgewood-remodeling": {
    what: "A photo-led website for a remodeler in Cranston, Rhode Island.",
    did: "Redesigned and built the whole site, plus the form that emails the owner.",
    proof: "Live client site",
    problem: "Their old site needed a current, professional replacement.",
    outcome: "Live on the client's own domain since November 2026.",
    beats: [
      { title: "Their own work sells it", text: "The client's own job photos lead the site, sized for phones and desktops.", media: "edgewood-project" },
      { title: "Six services, one page each", text: "Three project galleries sit beside them.", media: "edgewood-services" },
      { title: "Requests reach the owner", text: "The project form emails each request, with optional photos of the space.", media: "edgewood-form" },
    ],
  },
  // Source: description (10 heroes, 25 levels, 10 bosses), solution ("I modeled all 31 weapons in
  // Blender") and impact (version 1.10, several phone playtests).
  "heros-quest": {
    what: "A snake-style Roblox game where your train of heroes fights for you.",
    did: "Built pretty much everything, including 31 weapons modeled in Blender.",
    proof: "25 levels, 10 bosses",
    problem: "Snake movement, a growing party and automatic combat all have to read clearly on a phone.",
    outcome: "Version 1.10 after several phone playtests, getting ready for its public launch.",
    beats: [
      { title: "Pick who leads", text: "10 heroes, each with their own ultimate.", media: "heros-select" },
      { title: "You steer, they fight", text: "You guide the train, and the heroes attack on their own.", media: "heros-fight", moving: true },
      { title: "Play it your way", text: "Keyboard, gamepad and three touch control styles.", media: "heros-hud" },
    ],
  },
  pullworth: {
    what: "Snap a junkyard part and see what it's worth before you buy it.",
    did: "Built nearly all of it: the scan, the profit math and the eBay draft.",
    proof: "Working prototype",
    problem: "At the yard you have to decide fast, and the answer is spread over many places.",
    outcome: "A browser test runs a part from photo to saved history. Sold prices use demo data for now.",
    beats: [
      { title: "Buy, review or pass", text: "Each scan is saved with its value, the profit after fees and a clear verdict.", media: "pullworth-scans" },
      { title: "One app, phone or desktop", text: "AI guesses the part from your photos, and you fix anything it got wrong.", media: "pullworth-home" },
    ],
  },
  derma: {
    what: "AI screening support for dermatologists checking skin lesions.",
    did: "Built the Flutter app and coordinated how it talks to the AI backend.",
    proof: "2nd place, NVIDIA track",
    problem: "Dermatologists need fast, consistent support that doesn't replace their judgment.",
    outcome: "2nd place in the NVIDIA track at Hack@URI.",
    beats: [
      { title: "An answer with its confidence", text: "The app returns a result in real time and shows how sure the model is.", media: "derma-result" },
      { title: "Trained on about 10,000 images", text: "The team reported around 95% classification accuracy.", media: "derma-matrix" },
      { title: "Running in the cloud", text: "Flutter and Flask connect through Docker, Cloud Run and Firebase.", media: "derma-pipeline" },
    ],
  },
  "dont-get-caught": {
    what: "Finish your plate, but freeze before the Looker drops the newspaper.",
    did: "Built the rounds, the AI Looker, saves, and controls for PC, gamepad and touch.",
    proof: "Playable multiplayer game",
    problem: "Turn one social bluff into a full game that stays fair on PC, gamepad and touch.",
    outcome: "A complete multiplayer loop, with progression that never affects fairness.",
    beats: [
      { title: "Freeze before the paper drops", text: "The server owns the timing and decides who gets caught.", media: "dgc-paper", moving: true },
      { title: "Or be the Looker", text: "2-player rounds against an AI Looker, or 3 to 5 players with a human one.", media: "dgc-looker" },
      { title: "No pay-to-win edge", text: "Progression is cosmetic, so it never changes a round.", media: "dgc-cleared" },
    ],
  },
  "physics-grab": {
    what: "Grab, spin and fling props and characters in multiplayer Roblox.",
    did: "Built the grab, the client prediction and the server checks.",
    proof: "Tested with two clients",
    problem: "It has to feel instant for you while the server decides what really happens.",
    outcome: "A tested two-client slice with stable high-speed rotation.",
    beats: [
      { title: "Instant in your hands", text: "Your screen and the server run the same simulation at 60 Hz.", media: "physics-prop", moving: true },
      { title: "The spin jitter, fixed", text: "Mouse movement is added up and used once per physics step.", media: "physics-jitter" },
      { title: "The server has the last word", text: "It checks each grab and limits how things can move.", media: "physics-server" },
    ],
  },
  "grow-your-plant": {
    what: "An idle Roblox game about growing plants, opening crates and prestige.",
    did: "Built the economy, progression, saves and interface.",
    proof: "Ready for a public test",
    problem: "The economy and random rewards can't be trusted to the player's device.",
    outcome: "The first version is ready for a public test, with room to add purchases later.",
    beats: [
      { title: "A garden to fill", text: "Seed drops take your past bad luck into account.", media: "plant-garden" },
      { title: "Upgrades that stay", text: "The server owns every coin, roll and upgrade.", media: "plant-upgrades" },
    ],
  },
  "btb-creative-vision": {
    what: "A site for a Providence filmmaker that lets his footage lead.",
    did: "Rebuilt his site and added the filmstrip and a 3D logo.",
    proof: "Client preview",
    problem: "His work lives in video, but the old site showed it as static pages.",
    outcome: "A preview for his approval before the public launch.",
    beats: [
      { title: "A logo you can spin", text: "His artwork, rebuilt in Blender as chrome, turns with a drag.", media: "btb-logo", moving: true },
      { title: "The films play as you reach them", text: "The motion is modeled on the edits in his own work.", media: "btb-gallery" },
    ],
  },
  "luis-rosa": {
    what: "A site for a Rhode Island illustrator, with canvases you can spin.",
    did: "Designed and built it from his public work, 3D gallery included.",
    proof: "Concept preview",
    problem: "His paintings and murals live only on Instagram.",
    outcome: "A phone-first preview made to pitch him his own site.",
    beats: [
      { title: "See the back of the canvas", text: "Each painting is a stretched 3D canvas you can turn by hand.", media: "luis-spin", moving: true },
      { title: "The mural, as you scroll", text: "Scrolling plays the reel of his Static Streetwear mural.", media: "luis-mural" },
    ],
  },
  toonsync: {
    what: "Find, save and share movies, shows and music with friends.",
    did: "Built the app, accounts, social feeds and catalog connections.",
    proof: "Friends and shared lists",
    problem: "Discovery is split across services, and friends' tips get lost in messages.",
    outcome: "One social layer over TMDB and Deezer catalogs.",
    beats: [
      { title: "Recommendations from friends", text: "They land in one shared feed instead of getting lost in messages.", media: "toonsync-feed" },
      { title: "Look around first", text: "Guests can browse and keep a library before they sign up.", media: "toonsync-home" },
    ],
  },
  stitch: {
    what: "A Roblox UI framework with ready styles, components and hot reload.",
    did: "Designed the framework, its styling, docs and hot reload.",
    proof: "Published docs and demos",
    problem: "Roblox teams rebuild the same styling rules in every game.",
    outcome: "Several games can pull in one versioned package and share its pieces.",
    beats: [
      { title: "Say what it should look like", text: "Tailwind-style classes, turned into Roblox UI for you.", media: "stitch-home" },
      { title: "What it gives you", text: "Themes, styling, components and hot reload in one package.", media: "stitch-table" },
    ],
  },
  shadi: {
    what: "A local team of AI agents that helps emergency teams rank diagnoses.",
    did: "Helped build and connect the multi-agent system for NVIDIA DGX.",
    proof: "2nd place, NVIDIA DGX track",
    problem: "Doctors need help between triage and assessment, without sending patient data to the cloud.",
    outcome: "2nd place in the NVIDIA DGX track.",
    beats: [
      { title: "Right after triage", text: "Four specialist agents reason side by side.", media: "shadi-nurse" },
      { title: "Doctors get a checked report", text: "The agents debate, and a last safety check can veto unsafe advice.", media: "shadi-doctor" },
    ],
  },
  "maze-generator": {
    what: "A C++ maze generator that packs each cell's walls into 4 bits.",
    did: "Wrote the generator, wall encoding, commands and export.",
    proof: "Learning project",
    problem: "Learn how backtracking works without recursion.",
    outcome: "It backtracks with its own stack and exports mazes for a visualizer.",
    beats: [
      { title: "No recursion", text: "It backtracks with its own stack.", media: "maze-done" },
      { title: "Four bits a cell", text: "Each cell is one number that says which walls it has.", media: "maze-input" },
    ],
  },
  "zombies-game": {
    what: "A multiplayer zombies game built by a team of ten in Python.",
    did: "Led the team and built the inventory, weapons and collisions.",
    proof: "Led a team of 10",
    problem: "Learn game development and teamwork on a real project.",
    outcome: "Practice in leading a team, game architecture and merging code.",
    beats: [
      { title: "Weapons that connect", text: "Projectiles, collisions and an inventory, all written in Pygame.", media: "zombies-play" },
    ],
  },
  "project-manager-pro": {
    what: "A project management app with a SQL database and a web interface.",
    did: "Focused on the database design and connecting the full stack.",
    proof: "Team of four",
    problem: "Learn full-stack development and database design.",
    outcome: "Hands-on practice with a clean schema, a team and a full stack.",
    beats: [
      { title: "One full stack", text: "SQL, PHP, HTML and CSS working as one app.", media: "pm-home" },
      { title: "A clean schema", text: "The database is normalized to keep its data consistent.", media: "pm-user" },
    ],
  },
  "roblox-ai-system": {
    what: "Monsters for a Roblox horror game that react to what players do.",
    did: "Built and revised the enemy behavior for a freelance client.",
    proof: "Freelance client work",
    problem: "The client needed enemies that react to attention, distance and thrown objects.",
    outcome: "Delivered the revised monsters and found the lag came from a heavy 3D model.",
    beats: [
      { title: "It knows when you look away", text: "One monster steals items and only moves closer outside your view." },
      { title: "One of you isn't you", text: "Another secretly changes one player, who then sees teammates as orbs to collect." },
    ],
  },
};

// Channel surfing opens on the sharpest footage; the rest alternates games and software.
export const SURF_LINEUP = ["edgewood-remodeling", "heros-quest", "pullworth", "derma", "dont-get-caught"];
export const CASE_LINEUP = ["edgewood-remodeling", "pullworth", "heros-quest"];

export function lineup(ids: string[]) {
  return ids.flatMap((id) => browseLineup.filter((project) => project.id === id));
}

// Each clip opens on its strongest picture and skips the weak stretches. The first part starts on
// the poster's frame. Without an entry the whole clip plays.
const CUTS: Record<string, ClipCut[]> = {
  // Only the landing with the skyline. The rest of the clip holds on a screen of text.
  toonsync: [{ from: 0, to: 1.4, rate: 0.35 }],
  // The kitchen, then the space remodel; the services list between them is left out.
  "edgewood-remodeling": [{ from: 0, to: 1.25, rate: 0.4 }, { from: 5.8, to: 8, rate: 0.7 }],
  // The leader lineup. The fight that follows is one small figure on an empty floor.
  "heros-quest": [{ from: 0, to: 2.5, rate: 0.5 }],
  // Opens on the result screen.
  derma: [{ from: 6.8, to: 8.9, rate: 0.6 }],
  // Skips the blank page while the docs load.
  stitch: [{ from: 1.4, to: 2.75, rate: 0.5 }],
  "grow-your-plant": [{ from: 2, to: 7.9 }],
  // The finished maze first, then how it got there.
  "maze-generator": [{ from: 3.6, to: 6 }, { from: 0.6, to: 3.6 }],
  "physics-grab": [{ from: 0, to: 2.9, rate: 0.8 }],
};

const STILL_ONLY = new Set(["shadi"]);
const OFF_AIR = new Set(["roblox-ai-system"]);

/** Sharp 1280-wide footage for a full screen; null while a project is off the air. */
export function fullMedia(project: Project): { poster: string; clip?: string; cuts?: ClipCut[] } | null {
  if (OFF_AIR.has(project.id)) return null;
  const root = FULL_ROOT + project.id;
  return { poster: `${root}.jpg`, clip: STILL_ONLY.has(project.id) ? undefined : `${root}.mp4`, cuts: CUTS[project.id] };
}

export function beatMedia(beat: Beat) {
  if (!beat.media) return null;
  return { poster: `${FULL_ROOT}${beat.media}.jpg`, clip: beat.moving ? `${FULL_ROOT}${beat.media}.mp4` : undefined };
}

export function projectLinks(project: Project) {
  return [
    ...(project.sources ?? []),
    ...(project.github && !project.sources?.some((source) => source.href === project.github) ? [{ label: "GitHub", href: project.github }] : []),
  ];
}

/** Who a project speaks to, and so the one next step its page ends on. */
export function nextStep(project: Project): NextStep {
  if (project.category.startsWith("Client Web")) return "website";
  if (project.category.includes("Roblox")) return "roblox";
  return "hiring";
}
