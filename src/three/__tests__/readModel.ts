import { readFileSync } from "node:fs";

interface Header {
  nodes: { name: string; mesh?: number; translation?: number[] }[];
  meshes: { primitives: { attributes: { POSITION: number } }[] }[];
  accessors: { min?: number[]; max?: number[] }[];
}

/** Reads the names and sizes in a GLB's header, without unpacking its meshes. */
export function readModel(path: string) {
  const file = readFileSync(path);
  const header = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString("utf8")) as Header;
  function node(name: string) {
    const found = header.nodes.find((item) => item.name === name);
    if (!found) throw new Error(`${path} has no ${name}`);
    return found;
  }
  return {
    names: header.nodes.map(({ name }) => name),
    place: (name: string) => node(name).translation ?? [0, 0, 0],
    bounds(name: string) {
      const { mesh } = node(name);
      if (mesh === undefined) throw new Error(`${name} is not a mesh`);
      const { min, max } = header.accessors[header.meshes[mesh].primitives[0].attributes.POSITION];
      if (!min || !max) throw new Error(`${name} has no size`);
      return { min, max };
    },
  };
}
