import { describe, expect, it } from "vitest";
import {
  BoxGeometry, type BufferGeometry, Color, Group, Mesh, MeshLambertMaterial, MeshStandardMaterial, PlaneGeometry, ShaderLib, Texture,
  Vector3,
} from "three";
import { lightSet } from "../televisions/setLight";
import { eyesFrom, mergeParts, readFinish } from "../mergeParts";

type Part = Mesh<BufferGeometry, MeshStandardMaterial>;

function part(name: string, material: MeshStandardMaterial, x = 0) {
  const mesh = new Mesh(new PlaneGeometry(), material);
  mesh.name = name;
  mesh.position.x = x;
  return mesh;
}

describe("joining a model's parts", () => {
  it("makes one mesh of the plain parts and keeps each one's finish", () => {
    const model = new Group();
    const lamp = new MeshStandardMaterial({ color: "#00ff00", roughness: 0.3, metalness: 1, emissive: "#ff0000", emissiveIntensity: 0.5 });
    model.add(part("Shell", new MeshStandardMaterial({ color: "#ff0000", roughness: 0.6 })), part("Lamp", lamp, 1));
    mergeParts(model);
    expect(model.children).toHaveLength(1);
    const { geometry, material, name } = model.children[0] as Part;
    expect(name).toBe("Shell");
    expect(material.vertexColors).toBe(true);
    const read = (attribute: string, corner: number) => {
      const values = geometry.getAttribute(attribute);
      return Array.from({ length: values.itemSize }, (_, item) => values.getComponent(corner, item));
    };
    // The shell's four corners come first, then the lamp's.
    expect(read("color", 0)).toEqual(new Color("#ff0000").toArray());
    expect(read("color", 4)).toEqual(new Color("#00ff00").toArray());
    expect(read("finish", 0)[0]).toBeCloseTo(0.6);
    expect(read("finish", 4)[0]).toBeCloseTo(0.3);
    expect(read("finish", 4)[1]).toBe(1);
    expect(read("glow", 4)).toEqual([0.5, 0, 0]);
  });

  it("keeps apart what has its own picture or is asked for by name", () => {
    const model = new Group();
    const plain = new MeshStandardMaterial();
    const print = new MeshStandardMaterial({ map: new Texture() });
    model.add(part("Shell", plain), part("Feet", plain, 1), part("Handle", plain, 2), part("Label", print, 3));
    mergeParts(model, { apart: /^Handle$/ });
    expect(model.children.map(({ name }) => name).sort()).toEqual(["Handle", "Label", "Shell"]);
    expect((model.getObjectByName("Label") as Part).material).toBe(print);
    expect((model.getObjectByName("Label") as Part).geometry.getAttribute("uv")).toBeDefined();
  });

  it("draws rough parts with the cheaper material only when asked", () => {
    const model = new Group();
    model.add(part("Wall", new MeshStandardMaterial({ roughness: 0.9 })), part("Pipe", new MeshStandardMaterial({ roughness: 0.3 }), 1));
    mergeParts(model, { matt: true });
    // One batch with a shiny part in it stays shiny.
    expect((model.children[0] as Mesh).material).toBeInstanceOf(MeshStandardMaterial);
    const walls = new Group();
    walls.add(part("Wall", new MeshStandardMaterial({ roughness: 0.9 })));
    mergeParts(walls, { matt: true });
    expect((walls.children[0] as Mesh).material).toBeInstanceOf(MeshLambertMaterial);
  });

  it("leaves out faces that no place on any screen can see", () => {
    const box = () => {
      const model = new Group();
      model.add(new Mesh(new BoxGeometry(6, 1, 1), new MeshStandardMaterial()));
      model.position.set(0, 3, -2);
      return model;
    };
    const faces = (model: Group) => (model.children[0] as Mesh).geometry.index!.count / 3;
    const high = box();
    mergeParts(high);
    // Its front and its underside.
    expect(faces(high)).toBe(4);
    const moving = box();
    const eyes = [3, 0].flatMap((y) => {
      moving.position.y = y;
      return eyesFrom(moving);
    });
    mergeParts(moving, { eyes });
    // Its top as well, for the place where it stands low.
    expect(faces(moving)).toBe(6);
  });

  it("finds its place in three's standard shader, and the piece's lights go in after it", () => {
    const shader = { vertexShader: ShaderLib.physical.vertexShader, fragmentShader: ShaderLib.physical.fragmentShader };
    readFinish(shader);
    expect(shader.vertexShader).toContain("vFinish = finish;");
    expect(shader.fragmentShader).toContain("roughnessFactor *= vFinish.x;");
    expect(shader.fragmentShader).toContain("totalEmissiveRadiance += vGlow;");

    const model = new Group();
    model.add(part("Shell", new MeshStandardMaterial()), part("Feet", new MeshStandardMaterial(), 1));
    mergeParts(model);
    lightSet(model, "console");
    const key = (model.children[0] as Part).material.customProgramCacheKey();
    expect(key).toContain("finish");
    expect(key).toContain("set-light");
  });

  it("puts every part where it stood", () => {
    const model = new Group();
    const holder = new Group();
    holder.position.set(1, 2, 3);
    holder.add(part("Shell", new MeshStandardMaterial(), 4));
    model.add(holder);
    model.scale.setScalar(2);
    mergeParts(model);
    const { geometry } = model.getObjectByName("Shell") as Mesh;
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.getCenter(new Vector3()).toArray()).toEqual([5, 2, 3]);
  });
});
