import { createGarageRoom } from "./createGarageRoom";
import { createTable } from "./createTable";
import type { Group } from "three";

export interface ViewableAsset {
  id: string;
  label: string;
  category: string;
  accent: string;
  create: () => {
    group: Group;
    dispose: () => void;
  };
}

export const viewableAssets: ViewableAsset[] = [
  {
    id: "sunset-garage",
    label: "Sunset Garage",
    category: "Scene",
    accent: "#84cc16",
    create: createGarageRoom,
  },
  {
    id: "table",
    label: "Media Console",
    category: "Furniture",
    accent: "#f59e0b",
    create: createTable,
  },
];
