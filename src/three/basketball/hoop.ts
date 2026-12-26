import {
  Box3, BoxGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, PlaneGeometry, SRGBColorSpace, TorusGeometry, Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { disposeObjectTree } from "../disposeObjectTree";
import { drawTally } from "./tallyMarks";
import type { HoopShape } from "./ballPhysics";
import { addNetSway, type NetSway } from "./netSway";

/**
 * Far back on the left wall, above and behind the sets so it never covers one, turned out of the
 * wall toward the viewer so the board's face shows. `rim` is where the middle of the rim goes.
 */
export const HOOP_PLACE = { rim: new Vector3(-3.75, 2.75, -2.4), yaw: (62 * Math.PI) / 180 };

/** The hoop's model under public/. Set it to "models/hoop/hoop.glb" once that file is there. */
export const HOOP_MODEL: string | null = null;

const REQUIRED_PARTS = ["Backboard", "Rim", "Net", "Bracket", "RimCenter"] as const;
// How long the net takes to settle after a basket.
const SWISH_FADE = 2.6;
const SWISH_SPEED = 13;

export interface Hoop {
  group: Group;
  shape: HoopShape;
  /** Moves the net: 1 for a basket, less for a knock on the rim. */
  swish: (strength: number) => void;
  /** Lets the net settle. True while it is still moving. */
  update: (delta: number) => boolean;
  setStreak: (makes: number) => void;
  dispose: () => void;
}

/** The hoop model when it has shipped, or null to keep the stand-in. */
export async function loadHoop(): Promise<Hoop | null> {
  if (!HOOP_MODEL) return null;
  let model: Group | null = null;
  try {
    model = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(import.meta.env.BASE_URL + HOOP_MODEL)).scene;
    return hangHoop(model);
  } catch {
    if (model) disposeObjectTree(model);
    return null;
  }
}

/** Plain shapes with the same part names, until the model arrives. Faces +Z, in room units. */
export function createStandInHoop() {
  const model = new Group();
  const paint = new MeshStandardMaterial({ map: createBoardTexture(), roughness: 0.88 });
  const line = new MeshStandardMaterial({ color: "#a8431f", roughness: 0.8 });
  const steel = new MeshStandardMaterial({ color: "#c4511d", roughness: 0.5, metalness: 0.3 });
  const iron = new MeshStandardMaterial({ color: "#2b2a29", roughness: 0.6, metalness: 0.5 });
  // To the middle of the bar, which leaves 0.5 inside it.
  const rimRadius = 0.522;
  const boardZ = -0.664;

  const board = new Mesh(new BoxGeometry(1.45, 1, 0.06), paint);
  board.name = "Backboard";
  board.position.set(0, 0.3, boardZ);
  // The shooter's square, over the rim.
  for (const [width, height, x, y] of [
    [0.62, 0.028, 0, 0.21], [0.62, 0.028, 0, -0.21], [0.028, 0.42, -0.296, 0], [0.028, 0.42, 0.296, 0],
  ]) {
    const stripe = new Mesh(new BoxGeometry(width, height, 0.006), line);
    stripe.position.set(x, y, 0.033);
    board.add(stripe);
  }

  const rim = new Mesh(new TorusGeometry(rimRadius, 0.022, 8, 40), steel);
  rim.name = "Rim";
  rim.rotation.x = Math.PI / 2;

  const net = new Mesh(new CylinderGeometry(0.5, 0.25, 0.56, 24, 8, true), new MeshStandardMaterial({
    map: createNetTexture(), alphaTest: 0.45, side: DoubleSide, roughness: 0.95, color: "#e9e2d2",
  }));
  net.name = "Net";
  net.position.y = -0.3;

  const bracket = new Mesh(new BoxGeometry(0.26, 0.09, 0.12), iron);
  bracket.name = "Bracket";
  bracket.position.set(0, -0.02, boardZ + 0.09);
  // The board hangs off the wall at an angle; a post behind it carries it.
  const arm = new Mesh(new BoxGeometry(0.3, 0.7, 0.6), iron);
  arm.position.set(0, 0.32, -0.42);
  bracket.add(arm);

  const rimCenter = new Object3D();
  rimCenter.name = "RimCenter";
  model.add(board, rim, net, bracket, rimCenter);
  model.traverse((object) => {
    if (object instanceof Mesh) object.castShadow = object.receiveShadow = true;
  });
  return hangHoop(model);
}

/** Puts a hoop's rim at HOOP_PLACE and measures what the ball can hit from the parts themselves. */
export function hangHoop(model: Group): Hoop {
  const [board, rim, net, , rimCenter] = REQUIRED_PARTS.map((name) => {
    const part = model.getObjectByName(name);
    if (!part) throw new Error(`Hoop model has no ${name}`);
    return part;
  });
  const group = new Group();
  group.name = "Hoop";
  group.add(model);
  group.updateMatrixWorld(true);
  // Whatever the model's own origin is, the rim lands in the same place.
  model.position.sub(rimCenter.getWorldPosition(new Vector3()));
  group.updateMatrixWorld(true);

  // Measured before the turn, while the board is square to the axes.
  const boardBounds = new Box3().setFromObject(board);
  const rimBounds = boundsIn(rim);
  const netBounds = boundsIn(net);
  const rimTube = Math.max((rimBounds.max.y - rimBounds.min.y) / 2, 0.015);
  const boardCenter = boardBounds.getCenter(new Vector3());
  const boardSize = boardBounds.getSize(new Vector3());

  const marks = createMarks(boardSize.x);
  marks.mesh.position.set(boardCenter.x, boardBounds.max.y - boardSize.y * 0.12, boardBounds.max.z + 0.012);
  group.add(marks.mesh);

  const sways: NetSway[] = [];
  net.traverse((object) => {
    if (object instanceof Mesh) sways.push(addNetSway(object));
  });

  group.position.copy(HOOP_PLACE.rim);
  group.rotation.y = HOOP_PLACE.yaw;
  group.updateMatrixWorld(true);

  let swing = 0;
  let phase = 0;
  function showSwing() {
    for (const sway of sways) {
      sway.amount.value = swing;
      sway.phase.value = phase;
    }
  }

  return {
    group,
    shape: {
      rim: HOOP_PLACE.rim.clone(),
      // Across the hoop: the rim may include the plate that joins it to the board.
      rimRadius: (rimBounds.max.x - rimBounds.min.x) / 2 - rimTube,
      rimTube,
      netDepth: Math.max(-netBounds.min.y, 0.1),
      board: {
        center: boardCenter.applyMatrix4(group.matrixWorld),
        half: boardSize.multiplyScalar(0.5),
        yaw: HOOP_PLACE.yaw,
      },
    },
    swish(strength) {
      if (strength <= swing) return;
      swing = strength;
      phase = 0;
    },
    update(delta) {
      if (swing === 0) return false;
      swing *= Math.exp(-SWISH_FADE * delta);
      phase += SWISH_SPEED * delta;
      if (swing < 0.01) swing = 0;
      showSwing();
      return true;
    },
    setStreak: marks.set,
    dispose() {
      marks.dispose();
      disposeObjectTree(group);
    },
  };
}

/** A part's true bounds: setFromObject's corners overshoot once a round part is turned. */
function boundsIn(object: Object3D) {
  return new Box3().setFromObject(object, true);
}

function createMarks(boardWidth: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 96;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, opacity: 0.85 });
  const width = boardWidth * 0.62;
  const mesh = new Mesh(new PlaneGeometry(width, width / 4), material);
  mesh.name = "TallyMarks";
  return {
    mesh,
    set(makes: number) {
      drawTally(canvas, makes);
      texture.needsUpdate = true;
    },
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}

/** Old off-white paint over boards, worn through to the wood along the joints. */
function createBoardTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 352;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#cdbfa2";
    context.fillRect(0, 0, 512, 352);
    for (let streak = 0; streak < 260; streak++) {
      context.fillStyle = `rgba(${streak % 3 ? "120, 88, 54" : "250, 243, 226"}, ${0.03 + Math.random() * 0.07})`;
      context.fillRect(Math.random() * 512 - 60, Math.random() * 352, 40 + Math.random() * 200, 1 + Math.random() * 2);
    }
    for (let joint = 88; joint < 352; joint += 88) {
      context.fillStyle = "rgba(92, 64, 38, .55)";
      context.fillRect(0, joint, 512, 2);
      for (let chip = 0; chip < 16; chip++) {
        context.fillStyle = "rgba(128, 92, 56, .4)";
        context.fillRect(Math.random() * 512, joint - 3 + Math.random() * 4, 6 + Math.random() * 26, 2 + Math.random() * 3);
      }
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Diamond cords on a clear ground, repeated around the net. */
function createNetTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  if (context) {
    context.strokeStyle = "#ffffff";
    context.lineWidth = 7;
    const cell = 64;
    for (let x = -256; x < 768; x += cell) {
      for (const lean of [-1, 1]) {
        context.beginPath();
        context.moveTo(x, 0);
        context.lineTo(x + lean * 160, 256);
        context.stroke();
      }
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
