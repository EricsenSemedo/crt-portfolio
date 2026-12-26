import {
  Box3, BoxGeometry, CanvasTexture, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D,
  PlaneGeometry, SRGBColorSpace, TorusGeometry, Vector3,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { disposeObjectTree } from "../disposeObjectTree";
import { drawTally } from "./tallyMarks";
import { BALL_RADIUS, type HoopShape } from "./ballPhysics";
import { createNetCords } from "./netCords";
import { createNetSim, hooksRound, NET_CORDS, NET_DEPTH } from "./netSim";

/**
 * Far back on the left wall, above and behind the sets so it never covers one, turned out of the
 * wall toward the viewer so the board's face shows. `rim` is where the middle of the rim goes.
 */
export const HOOP_PLACE = { rim: new Vector3(-3.75, 2.75, -2.4), yaw: (62 * Math.PI) / 180 };

/** The hoop's model under public/. Set it to "models/hoop/hoop.glb" once that file is there. */
export const HOOP_MODEL: string | null = null;

const REQUIRED_PARTS = ["Backboard", "Rim", "Bracket", "RimCenter"] as const;
const UP = new Vector3(0, 1, 0);
// A hard knock on the rim swings the bottom of the net at this speed.
const HARDEST_KNOCK = 1.4;

export interface Hoop {
  group: Group;
  shape: HoopShape;
  /** Shakes the net when the ball hits the rim, away from the ball. */
  knock: (ball: Vector3, speed: number) => void;
  /** Moves the net on by a frame, round the ball if it moved. True while the net itself is moving. */
  update: (delta: number, ball: { from: Vector3; to: Vector3 } | null, calm: boolean) => boolean;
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

  const bracket = new Mesh(new BoxGeometry(0.26, 0.09, 0.12), iron);
  bracket.name = "Bracket";
  bracket.position.set(0, -0.02, boardZ + 0.09);
  // The board hangs off the wall at an angle; a post behind it carries it.
  const arm = new Mesh(new BoxGeometry(0.3, 0.7, 0.6), iron);
  arm.position.set(0, 0.32, -0.42);
  bracket.add(arm);

  const rimCenter = new Object3D();
  rimCenter.name = "RimCenter";
  model.add(board, rim, bracket, rimCenter);
  model.traverse((object) => {
    if (object instanceof Mesh) object.castShadow = object.receiveShadow = true;
  });
  return hangHoop(model);
}

/** Puts a hoop's rim at HOOP_PLACE, hangs its net, and measures what the ball can hit from the parts themselves. */
export function hangHoop(model: Group): Hoop {
  const [board, rim, , rimCenter] = REQUIRED_PARTS.map((name) => {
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
  // From the middle of the rim up: hooks may hang below the bar.
  const rimTube = Math.max(rimBounds.max.y, 0.01);
  // Across the hoop: the rim may include the plate that joins it to the board.
  const rimRadius = (rimBounds.max.x - rimBounds.min.x) / 2 - rimTube;
  const boardCenter = boardBounds.getCenter(new Vector3());
  const boardSize = boardBounds.getSize(new Vector3());

  const marks = createMarks(boardSize.x);
  marks.mesh.position.set(boardCenter.x, boardBounds.max.y - boardSize.y * 0.12, boardBounds.max.z + 0.012);
  group.add(marks.mesh);

  const net = createNetSim(readHooks(model) ?? hooksRound(rimRadius - rimTube, -rimTube));
  const cords = createNetCords(net);
  group.add(cords.mesh);

  group.position.copy(HOOP_PLACE.rim);
  group.rotation.y = HOOP_PLACE.yaw;
  group.updateMatrixWorld(true);

  const netBall = { from: new Vector3(), to: new Vector3(), radius: BALL_RADIUS };
  const push = new Vector3();
  /** From the room to the hoop's own axes. */
  const toHoop = (point: Vector3, out: Vector3) => out.copy(point).sub(HOOP_PLACE.rim).applyAxisAngle(UP, -HOOP_PLACE.yaw);

  return {
    group,
    shape: {
      rim: HOOP_PLACE.rim.clone(),
      rimRadius,
      rimTube,
      netDepth: NET_DEPTH,
      board: {
        center: boardCenter.applyMatrix4(group.matrixWorld),
        half: boardSize.multiplyScalar(0.5),
        yaw: HOOP_PLACE.yaw,
      },
    },
    knock(ball, speed) {
      toHoop(ball, push).setY(0).normalize().multiplyScalar(-Math.min(speed / 6, 1) * HARDEST_KNOCK);
      net.knock(push.x, push.z);
    },
    update(delta, ball, calm) {
      if (ball) {
        toHoop(ball.from, netBall.from);
        toHoop(ball.to, netBall.to);
      }
      const moved = net.update(delta, ball && netBall, calm);
      if (moved) cords.draw();
      return moved;
    },
    setStreak: marks.set,
    dispose() {
      marks.dispose();
      cords.mesh.dispose();
      disposeObjectTree(group);
    },
  };
}

/** The model's own hooks, NetHook00 to NetHook11, once the rim's middle is at the origin. */
function readHooks(model: Group) {
  const hooks: Vector3[] = [];
  for (let cord = 0; cord < NET_CORDS; cord++) {
    const hook = model.getObjectByName(`NetHook${String(cord).padStart(2, "0")}`);
    if (!hook) return null;
    hooks.push(hook.getWorldPosition(new Vector3()));
  }
  return hooks;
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
