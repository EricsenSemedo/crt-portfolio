import type { NextStep } from "./pitches";

// "Who's watching?" gives each visitor their own order, words and one closing step. Each has a link
// Ericsen can send: #/for/hiring, #/for/website, #/for/roblox.
export type AudienceId = "hiring" | "website" | "roblox";

export interface Audience {
  id: AudienceId;
  /** The pick on the "Who's watching?" screen. */
  name: string;
  /** Sits in the bar over the picture. */
  headline: string;
  lineup: string[];
  /** Shelf order, by group id. */
  shelves: string[];
  step: NextStep;
  /** What Ericsen did, told for this visitor. Projects without one keep their usual line. */
  did: Record<string, string>;
}

export const audiences: Record<AudienceId, Audience> = {
  hiring: {
    id: "hiring",
    name: "Hiring",
    headline: "Software and games I've built",
    lineup: ["pullworth", "toonsync", "derma", "heros-quest", "edgewood-remodeling"],
    shelves: ["software-and-ai", "game-development", "client-websites"],
    step: "hiring",
    did: {
      pullworth: "Built nearly all of it in TypeScript. A browser test runs a part from photo to saved history.",
      toonsync: "Built the app and data model on Next.js, Supabase and Postgres, with row-level security.",
      derma: "Built the Flutter app and coordinated how it talks to the Flask backend.",
      "heros-quest": "Built the server simulation, saves and combat, and a bot that plays the levels to test them.",
    },
  },
  website: {
    id: "website",
    name: "Need a website",
    headline: "Websites I've built",
    lineup: ["edgewood-remodeling", "btb-creative-vision", "luis-rosa"],
    shelves: ["client-websites", "software-and-ai", "game-development"],
    step: "website",
    did: {
      "edgewood-remodeling": "Each request goes straight to the owner's email, with photos of the space.",
      "btb-creative-vision": "Kept his colors and copy, and let his films do the talking.",
      "luis-rosa": "One red button starts a request in his Instagram messages.",
    },
  },
  roblox: {
    id: "roblox",
    name: "Need a Roblox dev",
    headline: "My Roblox work",
    lineup: ["heros-quest", "dont-get-caught", "physics-grab", "grow-your-plant", "roblox-ai-system"],
    shelves: ["game-development", "client-websites", "software-and-ai"],
    step: "roblox",
    did: {
      "heros-quest": "Player progress stays safe between runs, and new heroes, levels and bosses go in without new code.",
      "dont-get-caught": "A full round-based game with an AI opponent, saves, and controls for PC, gamepad and touch.",
      "physics-grab": "Grabbing feels instant for the player, while the server still decides what really happens.",
      "grow-your-plant": "Coins, crates, upgrades and saves are kept on the server, not trusted to the player's device.",
    },
  },
};

export function isAudienceId(value: string | null | undefined): value is AudienceId {
  return value === "hiring" || value === "website" || value === "roblox";
}
