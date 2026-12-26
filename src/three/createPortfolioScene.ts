import {
  ACESFilmicToneMapping,
  AmbientLight,
  Box3,
  CanvasTexture,
  Color,
  DirectionalLight,
  EquirectangularReflectionMapping,
  Group,
  ImageBitmapLoader,
  MathUtils,
  Mesh,
  Object3D,
  PerspectiveCamera,
  PMREMGenerator,
  PointLight,
  Quaternion,
  Raycaster,
  Scene,
  type ShaderMaterial,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { PORTFOLIO_CHANNELS, type PortfolioChannelId } from "../data/channels";
import { reelStills } from "../data/reel";
import { createGarageExterior } from "./assets/createGarageExterior";
import { loadGarageStructure } from "./assets/loadGarageStructure";
import { loadGameConsoles } from "./assets/loadGameConsoles";
import { loadMediaConsole } from "./assets/loadMediaConsole";
import { createDoorJambColliders } from "./assets/garageBounds";
import { createGarageRoom } from "./assets/createGarageRoom";
import { createTelevisionPreview } from "./assets/createTelevisionPreview";
import { createTable, createTableColliders, TABLE_LAYOUT } from "./assets/createTable";
import { createWantedPoster } from "./assets/createWantedPoster";
import { ROOM_MODELS } from "./assets/roomModels";
import { readDrag, type DragSample } from "./basketball/aim";
import { createBasketballPlay, LONGEST_BALL_FRAME, type ShotResult } from "./basketball/createBasketballPlay";
import { HOOP_PLACE } from "./basketball/hoop";
import { getShotYaw } from "./basketball/shotView";
import {
  getScreenTransitionDuration,
  getRandomScreenTransitionKind,
  type ScreenTransitionKind,
} from "./screenTransition";
import { drawTvStatic } from "../utils/tvStatic";
import { dropDownloads, startDownloads, takeDownload } from "./downloads";
import { SceneLoadingTracker, type SceneLoadingProgress } from "./sceneLoading";
import { glowFrom, loadTelevisions, measureCase, placeTelevision, TELEVISION_MODELS, type TelevisionChannel } from "./televisions/loadTelevisions";
import { createCrtGlass } from "./televisions/crtGlass";
import { lightSet } from "./televisions/setLight";
import { measureGlass } from "./televisions/tubeGlass";
import {
  getSceneLayout,
  getTubeCoverDistance,
  type SceneLayout,
} from "./responsiveScene";

export type ScreenTransitionResult = "completed" | "cancelled";

interface SceneAsset {
  group: Group;
  dispose: () => void;
}

/** What a set's glass says. The smaller sets print it larger, so all three look the same size in the room. */
interface ScreenCard {
  label: string;
  subtitle: string;
  labelSize: number;
}

type ChannelConfig = TelevisionChannel & ScreenCard;

const LABEL_SIZES: Record<PortfolioChannelId, number> = { home: 112, portfolio: 88, contact: 120 };

interface ScreenDisplay {
  canvas: HTMLCanvasElement;
  texture: CanvasTexture;
  material: ShaderMaterial;
  lastFrame: number;
  hoverStartedAt: number;
  /** What the reel last painted, so an unchanged frame is neither redrawn nor uploaded again. */
  reelKey: string | null;
}

interface ActiveScreenTransition {
  display: ScreenDisplay;
  source: HTMLCanvasElement;
  kind: ScreenTransitionKind;
  startedAt: number;
  duration: number;
  reverse: boolean;
  resolve: (result: ScreenTransitionResult) => void;
}

interface HeldScreenEffect {
  display: ScreenDisplay;
  source: HTMLCanvasElement;
  kind: ScreenTransitionKind;
  startedAt: number;
  active: boolean;
}

export interface PortfolioSceneController {
  canvas: HTMLCanvasElement;
  ready: Promise<void>;
  resize: (width: number, height: number) => void;
  render: (time: number) => void;
  pick: (clientX: number, clientY: number) => PortfolioChannelId | "basketball" | null;
  activateAt: (clientX: number, clientY: number) => PortfolioChannelId | "basketball" | null;
  /** Turns the view toward a point on screen, each axis from -1 to 1 (mouse look). */
  lookToward: (x: number, y: number) => void;
  /** Turns the view by a drag of this many pixels, so the room follows the finger. */
  lookBy: (dx: number, dy: number) => void;
  /** Lifts the ball to be thrown, from where the pointer went down on it. */
  pickUpBall: (clientX: number, clientY: number, time: number) => boolean;
  moveBall: (clientX: number, clientY: number, time: number) => void;
  /** Throws the ball the way it was dragged, or puts it down after hardly any drag. */
  releaseBall: () => void;
  dropBall: () => void;
  /** One throw without a pointer. Null when the ball is already in play. */
  shootBall: () => Promise<ShotResult | null>;
  setHovered: (id: PortfolioChannelId | null) => void;
  focus: (id: PortfolioChannelId, reducedMotion?: boolean, quick?: boolean) => Promise<void>;
  transitionScreen: (id: PortfolioChannelId, reducedMotion?: boolean) => Promise<ScreenTransitionResult>;
  setScreenEffectActive: (active: boolean) => void;
  reset: (reducedMotion?: boolean, quick?: boolean) => Promise<void>;
  dispose: () => void;
}

export interface CreatePortfolioSceneOptions {
  onLoadingProgress?: (progress: SceneLoadingProgress) => void;
}

const OVERVIEW_POSITION = new Vector3(0, 1.82, 7.55);
const OVERVIEW_TARGET = new Vector3(0, 0.05, -0.4);
// Each screen lights the room around it; hovering turns the set up.
// The viewer looks around the room: the mouse turns the head toward it on desktop, and a drag
// turns it on touch. Radians either side of the overview. Tall screens see a narrow slice, so
// they may turn further, far enough to bring the poster on the side wall to the middle.
const LOOK_YAW = 0.2;
const LOOK_YAW_TALL = 0.44;
const LOOK_PITCH = 0.08;
const LOOK_PITCH_TALL = 0.12;
// How quickly the view catches up: a slow, easy head turn after the mouse; close behind a finger.
const LOOK_EASE_POINTER = 4;
const LOOK_EASE_DRAG = 16;
// A phone turns to show the hoop for a shot, and turns back this long after the ball has settled.
const SHOT_VIEW_SECONDS = 4;
// Where the hoop is out of view, the room looks over to it once, slowly, after settling in.
const GLANCE_AFTER_SECONDS = 1.6;
const GLANCE_SECONDS = 3.2;
const LOOK_EASE_GLANCE = 1.3;
// A held ball moves this share of the way the pointer does; the rest of the drag is power.
const HELD_BALL_FOLLOW = 0.3;
const SCREEN_GLOW = 5;
const SCREEN_GLOW_HOVERED = 9;
// The prompt bobs for a while and then settles, so that a room at rest draws nothing but new TV pictures.
const PROMPT_SETTLES_AFTER = 4.5;
const PROMPT_SETTLED_AFTER = 6;
// Fastest redraw while only the prompt bobs (about 30 frames a second).
const PROMPT_FRAME_MS = 32;

const SKY_PICTURE = "environments/sunset-4k.webp";
const SKY_LIGHT = "environments/sunset-256.hdr";

export function createPortfolioScene(options: CreatePortfolioSceneOptions = {}): PortfolioSceneController {
  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  const scene = new Scene();
  scene.background = new Color("#0b0907");

  const camera = new PerspectiveCamera(38, 1, 0.1, 120);
  camera.position.copy(OVERVIEW_POSITION);
  camera.lookAt(OVERVIEW_TARGET);
  const overviewPosition = OVERVIEW_POSITION.clone();
  let sceneLayout = getSceneLayout(1280, 800);

  const renderer = new WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  // The sun and everything it lights hold still, so the shadow map is drawn only when a caster moves.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  // Reading link status blocks until each shader is built; production skips the check.
  renderer.debug.checkShaderErrors = !import.meta.env.PROD;

  // Late-night den: a dim warm room, one tungsten lamp, the last of the dusk, and the TVs.
  const ambient = new AmbientLight("#7d6a58", 0.14);
  const lamp = new PointLight("#ffb46b", 5, 9, 1.8);
  lamp.position.set(-3.4, 1.6, 2.2);
  const sunlight = new DirectionalLight("#ff9152", 0.45);
  // Same low sun direction as the rotated Industrial Sunset 02 panorama.
  sunlight.position.set(-13.204, 0.435, -34.724);
  sunlight.target.position.set(0, -1.16, 3);
  sunlight.castShadow = true;
  // Close round the things that cast a shadow, so a small map stays sharp.
  sunlight.shadow.mapSize.set(768, 512);
  Object.assign(sunlight.shadow.camera, { left: -7.2, right: 4.8, top: 5.3, bottom: -0.7, near: 0.5, far: 80 });
  sunlight.shadow.bias = -0.001;
  sunlight.shadow.normalBias = 0.025;
  // No more lights than these and the glow of the three screens: each one is worked out for every
  // pixel of the room. The light that shapes each piece is in its own material (lightSet).
  scene.add(ambient, lamp, sunlight, sunlight.target);

  const room = createGarageRoom();
  const table = createTable();
  table.group.position.set(0, TABLE_LAYOUT.topY, TABLE_LAYOUT.centerZ);
  // Pinned to the right-hand wall, in view of the overview and of a look that way.
  const wantedPoster = createWantedPoster();
  wantedPoster.group.position.set(4.66, 1.78, -0.35);
  wantedPoster.group.rotation.set(0, -Math.PI / 2, 0.03);
  wantedPoster.group.scale.setScalar(1.2);
  lightSet(table.group, "table");
  scene.add(room.group, table.group, wantedPoster.group);

  const channels = (["home", "portfolio", "contact"] as const).map((id): ChannelConfig => {
    const { title, number } = PORTFOLIO_CHANNELS[id];
    const { screenCenter, ...asset } = createTelevisionPreview(id);
    return { id, label: title.toUpperCase(), subtitle: `CH ${number}`, labelSize: LABEL_SIZES[id], asset, screenCenter };
  });

  const displays = new Map<PortfolioChannelId, ScreenDisplay>();

  channels.forEach((channel) => {
    const { group, screenPlane, hoverLight } = channel.asset;
    placeTelevision(group, channel.id, sceneLayout);
    lightSet(group, channel.id);
    hoverLight.intensity = SCREEN_GLOW;
    glowFrom(channel.screenCenter, hoverLight);
    scene.add(group);

    const display = createScreenDisplay(channel, lamp.position);
    const originalMaterial = screenPlane.material;
    if (Array.isArray(originalMaterial)) originalMaterial.forEach((material) => material.dispose());
    else originalMaterial.dispose();
    screenPlane.material = display.material;
    displays.set(channel.id, display);
  });

  const interactionPrompt = createInteractionPrompt();
  scene.add(interactionPrompt.sprite);
  // scripts/capture-room-stills.mjs photographs the room for the loading screen, where the name
  // sits instead of the prompt.
  const showPrompt = !new URLSearchParams(window.location.search).has("room-still");
  interactionPrompt.sprite.visible = showPrompt;

  const importedResources: Array<{ dispose: () => void }> = [];
  const roomColliders = [...createTableColliders(), ...createDoorJambColliders()];
  const ballPlay = createBasketballPlay(() => motionPreference.matches);
  ballPlay.setBoxes(roomColliders);
  scene.add(ballPlay.group);
  // One seat a channel, in order; null keeps that channel's built-in preview.
  let televisionSeats: Array<Group | null> = [];
  // Each set's case, in the same order, for the ball to hit and for taps.
  let televisionCases: Box3[] = [];
  let gameConsoles: Awaited<ReturnType<typeof loadGameConsoles>> | null = null;
  let isDisposed = false;
  // Nine assets, then the shader and texture warm-up, so the first visible frame does not stall.
  const loading = new SceneLoadingTracker(10, options.onLoadingProgress);
  const assetTasks: Promise<unknown>[] = [];
  const track = <T>(task: Promise<T>) => {
    assetTasks.push(task);
    loading.track(task);
    return task;
  };
  // Everything downloads from the start, in the order it matters: the sets, their table and the
  // garage, then the sky and the street, then the small things. Building it goes in the same three
  // steps, all before the loading screen fades, so nothing pops in.
  startDownloads([
    ...(["portfolio", "home", "contact"] as const).map((id) => TELEVISION_MODELS[id].path),
    ROOM_MODELS.consoleTable, ROOM_MODELS.garage,
  ]);
  startDownloads([
    SKY_PICTURE, SKY_LIGHT, ROOM_MODELS.street, ROOM_MODELS.consoleBlack, ROOM_MODELS.consoleWhite,
    ROOM_MODELS.basketball, ROOM_MODELS.hoop, ROOM_MODELS.wantedPoster,
  ], "low");
  const mediaConsole = loadMediaConsole();
  const first = Promise.allSettled([
    track(loadTelevisions(channels, () => isDisposed).then((televisions) => {
      if (!televisions) return;
      if (isDisposed) televisions.dispose();
      else {
        televisionSeats = televisions.seats;
        scene.add(televisions.group);
        applyResponsiveLayout(sceneLayout);
        updateCameraFraming();
        importedResources.push(televisions);
      }
    })),
    track(mediaConsole.then((importedTable) => {
      if (!importedTable) return;
      if (isDisposed) importedTable.dispose();
      else {
        table.group.visible = false;
        lightSet(importedTable.group, "table");
        scene.add(importedTable.group);
        importedResources.push(importedTable);
      }
    })),
    track(loadGarageStructure().then((garage) => {
      if (!garage) return;
      if (isDisposed) garage.dispose();
      else {
        room.group.visible = false;
        scene.add(garage.group);
        importedResources.push(garage);
        roomColliders.push(...garage.colliders);
        applyResponsiveLayout(sceneLayout);
      }
    })),
  ]);
  const second = Promise.allSettled([
    track(first.then(async () => {
      if (isDisposed) return;
      const exterior = await createGarageExterior();
      if (isDisposed) exterior.dispose();
      else {
        scene.add(exterior.group);
        importedResources.push(exterior);
      }
    })),
    track(first.then(async () => {
      if (isDisposed) return;
      const environment = await loadSunsetEnvironment(renderer, scene, () => isDisposed);
      if (!environment) return;
      if (isDisposed) environment.dispose();
      else importedResources.push(environment);
    })),
  ]);
  track(second.then(async () => {
    if (isDisposed) return;
    const consoles = await loadGameConsoles(await mediaConsole !== null);
    if (isDisposed) consoles.dispose();
    else {
      scene.add(consoles.group);
      importedResources.push(consoles);
      gameConsoles = consoles;
      applyResponsiveLayout(sceneLayout);
    }
  }));
  for (const load of [ballPlay.loadBall, ballPlay.loadHoopModel, wantedPoster.loadPaper]) {
    track(second.then(() => isDisposed ? undefined : load()));
  }

  loading.track(Promise.allSettled(assetTasks).then(warmUp));

  async function warmUp() {
    if (isDisposed) return;
    // Stand-ins hidden once the real models load never draw; keep their shaders out of the build.
    const hidden: Array<[Object3D, Object3D]> = [];
    scene.traverse((object) => { if (!object.visible && object.parent) hidden.push([object, object.parent]); });
    hidden.forEach(([object]) => object.removeFromParent());
    // compileAsync walks the scene before it returns, so the stand-ins go straight back.
    const compiled = renderer.compileAsync(scene, camera);
    hidden.forEach(([object, parent]) => parent.add(object));
    await Promise.race([compiled, new Promise((resolve) => setTimeout(resolve, 5000))]);
    // One texture per task, so decoding and uploading no longer pile into the first frame.
    const textures = new Set<Texture>([...displays.values()].map((display) => display.texture));
    if (scene.background instanceof Texture) textures.add(scene.background);
    scene.traverseVisible((object) => {
      if (!(object instanceof Mesh || object instanceof Sprite)) return;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value);
      }
    });
    for (const texture of textures) {
      if (isDisposed) return;
      renderer.initTexture(texture);
      await new Promise((resolve) => setTimeout(resolve));
    }
  }

  const allAssets: SceneAsset[] = [
    room,
    table,
    wantedPoster,
    ...channels.map((channel) => channel.asset),
  ];
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const lookTarget = OVERVIEW_TARGET.clone();
  // Yaw and pitch in radians; positive turns right and up.
  const look = { current: new Vector2(), target: new Vector2(), ease: LOOK_EASE_POINTER };
  let ballGrip: DragSample[] | null = null;
  // A turn made for a shot, to be undone unless the visitor looks elsewhere themselves.
  let shotView: { from: Vector2; to: Vector2; restedFor: number; seconds: number; ease: number } | null = null;
  // Set once the visitor has been shown the hoop, or has found their own way around.
  let hoopShown = false;
  let overviewFor = 0;
  let promptFor = 0;
  let lastFrameTime = performance.now();
  // The room draws only when something in view changed.
  let needsFrame = true;
  let lastDrawTime = 0;
  let hovered: PortfolioChannelId | null = null;
  let isOverview = true;
  // Every set previews its channel while you look around. Projects cycles real project
  // screens; Profile and Contact scroll through their own pages.
  const reelImages = loadReelImages();
  const pagePreviews = loadPagePreviews();
  let reelLastFrame = 0;
  const reelFor = (id: PortfolioChannelId, time: number) =>
    isOverview && !motionPreference.matches ? reelFrame(id, reelImages, pagePreviews, time) : null;
  let focusedChannel: PortfolioChannelId | null = null;
  let animation: {
    startedAt: number;
    duration: number;
    fromPosition: Vector3;
    toPosition: Vector3;
    fromTarget: Vector3;
    toTarget: Vector3;
    arcStrength: number;
    resolve: () => void;
  } | null = null;
  let screenTransition: ActiveScreenTransition | null = null;
  let heldScreenEffect: HeldScreenEffect | null = null;
  let navigationRequest = 0;

  function resize(width: number, height: number) {
    if (isDisposed) return;
    needsFrame = true;
    sceneLayout = getSceneLayout(width, height);
    camera.aspect = width / Math.max(height, 1);
    camera.fov = sceneLayout.fov;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, sceneLayout.pixelRatioCap));
    renderer.setSize(width, height, false);
    overviewPosition.set(...sceneLayout.camera);
    interactionPrompt.baseY = sceneLayout.promptY;
    interactionPrompt.sprite.position.x = sceneLayout.channelX[1];
    interactionPrompt.setLabel(
      window.matchMedia("(hover: none), (pointer: coarse)").matches
        ? "TAP A TV TO VIEW"
        : "CLICK A TV TO VIEW",
    );
    ballPlay.setSpot(sceneLayout.ballStartX);
    applyResponsiveLayout(sceneLayout);
    updateCameraFraming();
  }

  function updateCameraFraming() {
    const destination = focusedChannel ? getFocusDestination(focusedChannel) : {
      position: overviewPosition,
      target: new Vector3(...sceneLayout.target),
    };
    if (destination) {
      if (animation) {
        animation.toPosition.copy(destination.position);
        animation.toTarget.copy(destination.target);
      } else {
        camera.position.copy(destination.position);
        lookTarget.copy(destination.target);
        camera.lookAt(lookTarget);
      }
    }
  }

  function render(time: number) {
    if (isDisposed) return;
    // After a pause (hidden tab, open channel) the drawing buffer may be gone: draw again.
    if (time - lastFrameTime > 250) needsFrame = true;
    const elapsed = (time - lastFrameTime) / 1000;
    const delta = Math.min(Math.max(elapsed, 0), 0.033);
    lastFrameTime = time;
    if (ballGrip) ballPlay.hold(aimBallRay(ballGrip), readBallDrag(ballGrip));
    // The ball keeps real time on a slow phone; its physics splits a long frame into small steps.
    const ballFrame = ballPlay.update(Math.min(Math.max(elapsed, 0), LONGEST_BALL_FRAME));
    if (ballFrame.moved) renderer.shadowMap.needsUpdate = true;
    if (ballFrame.draw) needsFrame = true;
    if (shotView) returnShotView(delta);
    else if (!hoopShown && isOverview && !animation) {
      overviewFor += delta;
      if (overviewFor >= GLANCE_AFTER_SECONDS) glanceAtHoop();
    }
    if (interactionPrompt.sprite.visible) {
      promptFor += delta;
      const bob = motionPreference.matches ? 0 : 1 - MathUtils.smoothstep(promptFor, PROMPT_SETTLES_AFTER, PROMPT_SETTLED_AFTER);
      interactionPrompt.sprite.position.y = interactionPrompt.baseY + Math.sin(time * 0.0032) * 0.07 * bob;
      interactionPrompt.material.opacity = 0.88 + Math.sin(time * 0.0024) * 0.08 * bob;
      if (bob > 0 && time - lastDrawTime >= PROMPT_FRAME_MS) needsFrame = true;
    }
    if (animation) {
      needsFrame = true;
      const progress = Math.min((time - animation.startedAt) / animation.duration, 1);
      const eased = easeInOutCubic(progress);
      camera.position.lerpVectors(animation.fromPosition, animation.toPosition, eased);
      camera.position.y += Math.sin(progress * Math.PI) * animation.arcStrength;
      lookTarget.lerpVectors(animation.fromTarget, animation.toTarget, eased);
      camera.lookAt(lookTarget);
      if (progress >= 1) {
        const resolve = animation.resolve;
        animation = null;
        resolve();
      }
    } else if (isOverview) {
      if (look.current.distanceToSquared(look.target) > 1e-10) needsFrame = true;
      else look.current.copy(look.target);
      look.current.lerp(look.target, motionPreference.matches ? 1 : 1 - Math.exp(-look.ease * delta));
      const limits = lookLimits();
      // The head leans a little with the turn, so near and far things part like real depth.
      camera.position.copy(overviewPosition);
      camera.position.x += (look.current.x / limits.yaw) * 0.16;
      camera.position.y += (look.current.y / limits.pitch) * 0.08;
      // Applied to the look target, so a click that starts a zoom carries on from where you look.
      lookTarget.set(...sceneLayout.target);
      const distance = camera.position.distanceTo(lookTarget);
      lookTarget.x += Math.tan(look.current.x) * distance;
      lookTarget.y += Math.tan(look.current.y) * distance;
      camera.lookAt(lookTarget);
    }

    if (screenTransition) {
      const progress = Math.min((time - screenTransition.startedAt) / screenTransition.duration, 1);
      drawScreenTransition(
        screenTransition.display.canvas,
        screenTransition.source,
        screenTransition.kind,
        progress,
        screenTransition.reverse,
      );
      screenTransition.display.texture.needsUpdate = true;
      screenTransition.display.reelKey = null;
      needsFrame = true;
      if (progress >= 1) {
        const completed = screenTransition;
        const resolve = completed.resolve;
        screenTransition = null;
        if (!completed.reverse) {
          heldScreenEffect = {
            display: completed.display,
            source: completed.source,
            kind: completed.kind,
            startedAt: time,
            active: completed.kind === "signal-acquisition",
          };
        }
        resolve("completed");
      }
    } else if (
      heldScreenEffect?.kind === "signal-acquisition"
      && heldScreenEffect.active
      && time - heldScreenEffect.display.lastFrame > 70
    ) {
      const progress = ((time - heldScreenEffect.startedAt) % 240) / 240;
      drawScreenTransition(
        heldScreenEffect.display.canvas,
        heldScreenEffect.source,
        heldScreenEffect.kind,
        progress,
        false,
        true,
      );
      heldScreenEffect.display.texture.needsUpdate = true;
      heldScreenEffect.display.lastFrame = time;
      heldScreenEffect.display.reelKey = null;
      needsFrame = true;
    } else if (hovered && !motionPreference.matches) {
      const display = displays.get(hovered);
      const channel = channels.find((item) => item.id === hovered);
      if (display && channel && time - display.lastFrame > 70) {
        drawScreen(display.canvas, channel, time - display.hoverStartedAt, reelFor(hovered, time));
        display.texture.needsUpdate = true;
        display.lastFrame = time;
        display.reelKey = null;
        needsFrame = true;
      }
    }
    if (!screenTransition && time - reelLastFrame > 70) {
      reelLastFrame = time;
      for (const channel of channels) {
        const reel = channel.id === hovered ? null : reelFor(channel.id, time);
        const display = displays.get(channel.id);
        if (!reel || !display) continue;
        // A held picture is already on the set; repaint only when the frame shows something new.
        const key = reelKey(reel, display.canvas.width, display.canvas.height);
        if (key !== null && key === display.reelKey) continue;
        display.reelKey = key;
        drawScreen(display.canvas, channel, 0, reel);
        display.texture.needsUpdate = true;
        needsFrame = true;
      }
    }
    if (!needsFrame) return;
    needsFrame = false;
    lastDrawTime = time;
    renderer.render(scene, camera);
  }

  function lookLimits() {
    return sceneLayout.portrait ? { yaw: LOOK_YAW_TALL, pitch: LOOK_PITCH_TALL } : { yaw: LOOK_YAW, pitch: LOOK_PITCH };
  }

  function pickHit(clientX: number, clientY: number) {
    setRaycasterFromClient(clientX, clientY);
    const { ray } = raycaster;
    // Anywhere on a set counts, not only its glass: the small one is a small target for a thumb.
    let id: PortfolioChannelId | null = null;
    let nearest = Infinity;
    for (const [index, bounds] of televisionCases.entries()) {
      const distance = ray.intersectBox(bounds, new Vector3())?.distanceTo(ray.origin) ?? Infinity;
      if (distance >= nearest) continue;
      nearest = distance;
      id = channels[index].id;
    }
    const ballPoint = ballPlay.hit(ray);
    if (ballPoint && ballPoint.distanceTo(ray.origin) < nearest) return { id: "basketball" as const, ballPoint };
    return { id, ballPoint: null };
  }

  function pick(clientX: number, clientY: number) {
    return pickHit(clientX, clientY).id;
  }

  function activateAt(clientX: number, clientY: number) {
    const { id, ballPoint } = pickHit(clientX, clientY);
    if (ballPoint) ballPlay.bounce(ballPoint);
    return id;
  }

  function pickUpBall(clientX: number, clientY: number, time: number) {
    if (!isOverview || !ballPlay.pickUp()) return false;
    hoopShown = true;
    ballGrip = [{ x: clientX, y: clientY, time }];
    turnToHoop();
    return true;
  }

  function moveBall(clientX: number, clientY: number, time: number) {
    if (!ballGrip) return;
    ballGrip.push({ x: clientX, y: clientY, time });
    // The start of the drag and its newest moments are all that a throw reads.
    if (ballGrip.length > 60) ballGrip.splice(1, 20);
  }

  function releaseBall() {
    if (!ballGrip) return;
    const ray = aimBallRay(ballGrip);
    const drag = readBallDrag(ballGrip);
    ballPlay.hold(ray, drag);
    ballPlay.letGo(drag, ray.origin);
    ballGrip = null;
  }

  function dropBall() {
    ballGrip = null;
    ballPlay.drop();
  }

  function shootBall() {
    if (isDisposed || !isOverview) return Promise.resolve(null);
    hoopShown = true;
    const shot = ballPlay.shoot();
    if (ballPlay.isInPlay()) turnToHoop();
    return shot;
  }

  function readBallDrag(grip: DragSample[]) {
    return readDrag(grip, performance.now(), renderer.domElement.clientHeight);
  }

  /** The line of sight through the held ball. */
  function aimBallRay(grip: DragSample[]) {
    const from = grip[0];
    const to = grip[grip.length - 1];
    setRaycasterFromClient(from.x + (to.x - from.x) * HELD_BALL_FOLLOW, from.y + (to.y - from.y) * HELD_BALL_FOLLOW);
    return raycaster.ray;
  }

  function glanceAtHoop() {
    hoopShown = true;
    turnToHoop(GLANCE_SECONDS, LOOK_EASE_GLANCE);
  }

  function turnToHoop(seconds = SHOT_VIEW_SECONDS, ease = LOOK_EASE_POINTER) {
    if (motionPreference.matches) return;
    const halfView = Math.atan(Math.tan(MathUtils.degToRad(camera.fov) / 2) * camera.aspect);
    const hoopAngle = Math.atan2(HOOP_PLACE.rim.x - overviewPosition.x, overviewPosition.z - HOOP_PLACE.rim.z);
    const yaw = getShotYaw(look.target.x, hoopAngle, halfView, lookLimits().yaw);
    if (yaw === look.target.x) {
      // Already turned or turning there: a shot during the glance takes over its pace and its stay.
      if (shotView) {
        Object.assign(shotView, { restedFor: 0, seconds, ease });
        look.ease = ease;
      }
      return;
    }
    const to = new Vector2(yaw, look.target.y);
    shotView = { from: shotView?.from ?? look.target.clone(), to, restedFor: 0, seconds, ease };
    look.target.copy(to);
    look.ease = ease;
  }

  function returnShotView(delta: number) {
    if (!shotView) return;
    if (!look.target.equals(shotView.to)) {
      shotView = null;
      return;
    }
    shotView.restedFor = ballPlay.isInPlay() ? 0 : shotView.restedFor + delta;
    if (shotView.restedFor < shotView.seconds) return;
    look.target.copy(shotView.from);
    look.ease = shotView.ease;
    shotView = null;
  }

  function setRaycasterFromClient(clientX: number, clientY: number) {
    const bounds = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - bounds.left) / bounds.width) * 2 - 1;
    pointer.y = -((clientY - bounds.top) / bounds.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
  }

  function lookToward(x: number, y: number) {
    // The room holds still for reduced motion until someone drags it themselves. Inside a set,
    // input waits: the pull back out always starts level.
    if (motionPreference.matches || !isOverview) return;
    const limits = lookLimits();
    // Calm near the middle, where the sets are, and turning more toward the edges.
    const curve = (value: number) => Math.sign(value) * Math.abs(MathUtils.clamp(value, -1, 1)) ** 1.4;
    look.target.set(curve(x) * limits.yaw, curve(y) * limits.pitch);
    look.ease = LOOK_EASE_POINTER;
  }

  function lookBy(dx: number, dy: number) {
    if (!isOverview) return;
    hoopShown = true;
    // The view turns as far as the finger moves, so the room stays under it.
    const height = Math.max(renderer.domElement.clientHeight, 1);
    const radiansPerPixel = (2 * Math.tan(MathUtils.degToRad(camera.fov) / 2)) / height;
    const limits = lookLimits();
    look.target.set(
      MathUtils.clamp(look.target.x - dx * radiansPerPixel, -limits.yaw, limits.yaw),
      MathUtils.clamp(look.target.y + dy * radiansPerPixel, -limits.pitch, limits.pitch),
    );
    look.ease = LOOK_EASE_DRAG;
  }

  function setHovered(next: PortfolioChannelId | null) {
    if (hovered === next) return;
    needsFrame = true;
    channels.forEach((channel) => {
      channel.asset.hoverLight.intensity = channel.id === next ? SCREEN_GLOW_HOVERED : SCREEN_GLOW;
      const display = displays.get(channel.id);
      if (display && channel.id !== next) {
        // Repaint with the set's current reel frame; a bare card flashes for a frame before the reel loop catches up.
        drawScreen(display.canvas, channel, 0, reelFor(channel.id, performance.now()));
        display.texture.needsUpdate = true;
        display.reelKey = null;
      }
    });
    if (next) {
      const display = displays.get(next);
      if (display) display.hoverStartedAt = performance.now();
    }
    hovered = next;
  }

  function getFocusDestination(id: PortfolioChannelId) {
    const channel = channels.find((item) => item.id === id);
    if (!channel) return null;
    const { screenCenter, asset: { screenPlane } } = channel;
    const screenPosition = screenCenter.getWorldPosition(new Vector3());
    const screenDirection = new Vector3(0, 0, 1).applyQuaternion(screenCenter.getWorldQuaternion(new Quaternion()));
    const glass = measureGlass(screenPlane.geometry);
    const worldScale = screenPlane.getWorldScale(new Vector3());
    const coverDistance = Math.max(getTubeCoverDistance({
      width: glass.width * worldScale.x,
      height: glass.height * worldScale.y,
      depth: glass.depth * worldScale.z,
      corner: glass.corner * Math.min(worldScale.x, worldScale.y),
    }, camera.aspect, camera.fov), camera.near * 1.5);
    const destination = screenPosition.clone().add(
      screenDirection.multiplyScalar(coverDistance),
    );
    return { position: destination, target: screenPosition };
  }

  function focus(id: PortfolioChannelId, reducedMotion = false, quick = false) {
    if (isDisposed) return Promise.resolve();
    const destination = getFocusDestination(id);
    if (!destination) return Promise.resolve();
    navigationRequest++;
    if (screenTransition) {
      screenTransition.resolve("cancelled");
      screenTransition = null;
    }
    heldScreenEffect = null;
    dropBall();
    shotView = null;
    focusedChannel = id;
    // The zoom starts from where you look; coming back out, the room starts level again.
    look.current.set(0, 0);
    look.target.set(0, 0);
    interactionPrompt.sprite.visible = false;
    isOverview = false;
    needsFrame = true;
    return animateTo(destination.position, destination.target, reducedMotion ? 1 : quick ? 380 : 760, 0.18);
  }

  function transitionScreen(id: PortfolioChannelId, reducedMotion = false) {
    if (isDisposed) return Promise.resolve("cancelled" as const);
    const channel = channels.find((item) => item.id === id);
    const display = displays.get(id);
    if (!channel || !display || reducedMotion) return Promise.resolve("completed" as const);
    if (screenTransition) screenTransition.resolve("cancelled");
    // Start from the picture already on the set, so the click never cuts to a bare card first.
    const source = document.createElement("canvas");
    source.width = display.canvas.width;
    source.height = display.canvas.height;
    source.getContext("2d")?.drawImage(display.canvas, 0, 0);
    const kind = getRandomScreenTransitionKind();
    return new Promise<ScreenTransitionResult>((resolve) => {
      screenTransition = {
        display,
        source,
        kind,
        startedAt: performance.now(),
        duration: getScreenTransitionDuration(kind),
        reverse: false,
        resolve,
      };
    });
  }

  function setScreenEffectActive(active: boolean) {
    if (!heldScreenEffect || heldScreenEffect.kind !== "signal-acquisition") return;
    heldScreenEffect.active = active;
    heldScreenEffect.startedAt = performance.now();
  }

  async function reset(reducedMotion = false, quick = false) {
    if (isDisposed) return;
    const request = ++navigationRequest;
    if (screenTransition) {
      const resolve = screenTransition.resolve;
      screenTransition = null;
      resolve("cancelled");
    }
    if (heldScreenEffect && !reducedMotion) {
      const effect = heldScreenEffect;
      heldScreenEffect = null;
      await new Promise<ScreenTransitionResult>((resolve) => {
        screenTransition = {
          display: effect.display,
          source: effect.source,
          kind: effect.kind,
          startedAt: performance.now(),
          duration: getScreenTransitionDuration(effect.kind),
          reverse: true,
          resolve,
        };
      });
    } else {
      heldScreenEffect = null;
    }
    if (isDisposed || request !== navigationRequest) return;
    channels.forEach((channel) => {
      const display = displays.get(channel.id);
      if (!display) return;
      drawScreen(display.canvas, channel, 0);
      display.texture.needsUpdate = true;
      display.reelKey = null;
    });
    needsFrame = true;
    isOverview = true;
    focusedChannel = null;
    interactionPrompt.sprite.visible = showPrompt;
    promptFor = 0;
    return animateTo(
      overviewPosition,
      new Vector3(...sceneLayout.target),
      reducedMotion ? 1 : quick ? 280 : 620,
      0.1,
    );
  }

  function applyResponsiveLayout(layout: SceneLayout) {
    // The sets move, and their shadows with them.
    renderer.shadowMap.needsUpdate = true;
    needsFrame = true;
    channels.forEach((channel, index) => {
      placeTelevision(televisionSeats[index] ?? channel.asset.group, channel.id, layout);
    });
    televisionCases = channels.map((channel, index) => measureCase(televisionSeats[index] ?? channel.asset.group));
    const consoleCase = gameConsoles?.place(layout.consoleX);
    ballPlay.setBoxes([...roomColliders, ...televisionCases, ...(consoleCase ? [consoleCase] : [])]);
  }

  function animateTo(position: Vector3, target: Vector3, duration: number, arcStrength: number) {
    if (isDisposed) return Promise.resolve();
    if (animation) animation.resolve();
    return new Promise<void>((resolve) => {
      animation = {
        startedAt: performance.now(),
        duration,
        fromPosition: camera.position.clone(),
        toPosition: position.clone(),
        fromTarget: lookTarget.clone(),
        toTarget: target.clone(),
        arcStrength,
        resolve,
      };
    });
  }

  function dispose() {
    if (isDisposed) return;
    isDisposed = true;
    loading.dispose();
    dropDownloads();
    if (animation) animation.resolve();
    if (screenTransition) screenTransition.resolve("cancelled");
    displays.forEach((display) => {
      display.texture.dispose();
      display.material.dispose();
    });
    channels.forEach((channel) => channel.asset.screenPlane.geometry.dispose());
    allAssets.forEach((asset) => asset.dispose());
    importedResources.forEach((resource) => resource.dispose());
    interactionPrompt.dispose();
    ballPlay.dispose();
    sunlight.shadow.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  }

  return {
    canvas: renderer.domElement,
    ready: loading.ready.then(() => {
      if (!isDisposed) render(performance.now());
    }),
    resize,
    render,
    pick,
    activateAt,
    lookToward,
    lookBy,
    pickUpBall,
    moveBall,
    releaseBall,
    dropBall,
    shootBall,
    setHovered,
    focus,
    transitionScreen,
    setScreenEffectActive,
    reset,
    dispose,
  };
}

function createInteractionPrompt() {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 240;
  const context = canvas.getContext("2d");
  let currentLabel = "";

  function drawPrompt(label: string) {
    if (!context || label === currentLabel) return;
    currentLabel = label;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = "600 46px monospace";
    // Dark behind the words first, so that they read over roofs, windows and the sunset alike.
    context.fillStyle = "#f3ebdd";
    context.shadowColor = "#05060e";
    context.shadowBlur = 26;
    for (let layer = 0; layer < 3; layer++) context.fillText(label, canvas.width / 2, 72);
    context.shadowColor = "rgba(255, 179, 71, .55)";
    context.shadowBlur = 10;
    context.fillText(label, canvas.width / 2, 72);

    context.beginPath();
    const pointerX = canvas.width / 2;
    context.moveTo(pointerX - 34, 130);
    context.lineTo(pointerX + 34, 130);
    context.lineTo(pointerX, 196);
    context.closePath();
    context.fillStyle = "#ffc478";
    context.shadowBlur = 26;
    context.fill();
  }

  drawPrompt("TAP A TV TO VIEW");

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const material = new SpriteMaterial({
    map: texture,
    color: "#f8fafa",
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  const sprite = new Sprite(material);
  const baseY = 2.72;
  sprite.name = "InteractionPrompt";
  sprite.position.set(0, baseY, -0.12);
  sprite.scale.set(2.55, 0.8, 1);
  sprite.renderOrder = 20;

  return {
    sprite,
    material,
    baseY,
    setLabel: (label: string) => {
      drawPrompt(label);
      texture.needsUpdate = true;
    },
    dispose: () => {
      sprite.removeFromParent();
      texture.dispose();
      material.dispose();
    },
  };
}

/** Gives a loader a file from the downloads. */
async function readDownload<T>(path: string, type: string, read: (url: string) => Promise<T>) {
  const url = URL.createObjectURL(new Blob([await takeDownload(path)], { type }));
  try {
    return await read(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function loadSunsetEnvironment(renderer: WebGLRenderer, scene: Scene, disposed: () => boolean) {
  const [hdrResult, skyResult] = await Promise.allSettled([
    readDownload(SKY_LIGHT, "image/vnd.radiance", (url) => new HDRLoader().loadAsync(url)),
    // Decoded off the main thread; the flip happens in the decode, as TextureLoader's upload would.
    readDownload(SKY_PICTURE, "image/webp", (url) => new ImageBitmapLoader().setOptions({ imageOrientation: "flipY" }).loadAsync(url)),
  ]);
  const source = hdrResult.status === "fulfilled" ? hdrResult.value : null;
  const sky = skyResult.status === "fulfilled" ? new Texture(skyResult.value) : null;
  if (sky) {
    sky.flipY = false;
    sky.needsUpdate = true;
  }
  const disposeSky = () => {
    sky?.dispose();
    (sky?.image as ImageBitmap | undefined)?.close();
  };
  if (disposed()) {
    source?.dispose();
    disposeSky();
    return null;
  }
  // Native environment backgrounds stay at infinity as the camera moves.
  scene.backgroundRotation.y = scene.environmentRotation.y = 2.5364;
  // Dim whichever sky loads to dusk, including the HDR fallback below.
  scene.backgroundIntensity = 0.27;
  if (sky) {
    sky.mapping = EquirectangularReflectionMapping;
    sky.colorSpace = SRGBColorSpace;
    scene.background = sky;
  }
  let environment: ReturnType<PMREMGenerator["fromEquirectangular"]> | null = null;
  if (source) {
    const generator = new PMREMGenerator(renderer);
    try {
      environment = generator.fromEquirectangular(source);
      scene.environment = environment.texture;
      scene.environmentIntensity = 0.12;
      if (!sky) scene.background = environment.texture;
    } catch {
      // The high-resolution background can still work without reflections.
    } finally {
      generator.dispose();
      source.dispose();
    }
  }
  return { dispose() {
    if (scene.background === sky || scene.background === environment?.texture) scene.background = null;
    if (scene.environment === environment?.texture) scene.environment = null;
    disposeSky();
    environment?.dispose();
  } };
}

function createScreenDisplay(card: ScreenCard, lamp: Vector3): ScreenDisplay {
  const canvas = document.createElement("canvas");
  // 4:3, like the glass it is wrapped on.
  canvas.width = 768;
  canvas.height = 576;
  drawScreen(canvas, card, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  const material = createCrtGlass(texture, canvas.width / canvas.height, lamp);
  return { canvas, texture, material, lastFrame: 0, hoverStartedAt: 0, reelKey: null };
}

interface ReelFrame {
  image?: HTMLImageElement;
  /** How far down a page preview has scrolled, 0 to 1. */
  scroll?: number;
  staticAmount: number;
}

const REEL_SLOT_MS = 2600;
const REEL_STATIC_MS = 160;
// A page preview rests at the top, glides to the bottom, rests, then cuts back through static.
const PAGE_HOLD_TOP_MS = 1400;
const PAGE_SCROLL_MS = 7000;
const PAGE_HOLD_BOTTOM_MS = 1400;
const PAGE_CYCLE_MS = PAGE_HOLD_TOP_MS + PAGE_SCROLL_MS + PAGE_HOLD_BOTTOM_MS;

// Stills of the real pages, regenerated with scripts/capture-room-previews.mjs. Offsets keep the sets out of step.
const PAGE_PREVIEWS: Partial<Record<PortfolioChannelId, { src: string; offset: number }>> = {
  home: { src: `${import.meta.env.BASE_URL}room/profile-preview.webp`, offset: 0 },
  contact: { src: `${import.meta.env.BASE_URL}room/contact-preview.webp`, offset: 4300 },
};

function loadPagePreviews() {
  const previews = new Map<PortfolioChannelId, { image: HTMLImageElement; offset: number }>();
  for (const [id, preview] of Object.entries(PAGE_PREVIEWS) as [PortfolioChannelId, { src: string; offset: number }][]) {
    const image = new Image();
    image.src = preview.src;
    previews.set(id, { image, offset: preview.offset });
  }
  return previews;
}

function loadReelImages() {
  return reelStills.map((src) => {
    const image = new Image();
    image.src = src;
    return image;
  });
}

function reelFrame(
  id: PortfolioChannelId,
  images: HTMLImageElement[],
  pages: Map<PortfolioChannelId, { image: HTMLImageElement; offset: number }>,
  time: number,
): ReelFrame | null {
  const page = pages.get(id);
  if (page) {
    if (!page.image.complete || page.image.naturalWidth === 0) return null;
    const intoCycle = (time + page.offset) % PAGE_CYCLE_MS;
    const scrolled = Math.min(Math.max((intoCycle - PAGE_HOLD_TOP_MS) / PAGE_SCROLL_MS, 0), 1);
    return {
      image: page.image,
      scroll: easeInOutCubic(scrolled),
      staticAmount: intoCycle < REEL_STATIC_MS ? 1 - intoCycle / REEL_STATIC_MS : 0,
    };
  }
  if (id !== "portfolio") return null;
  const ready = images.filter((image) => image.complete && image.naturalWidth > 0);
  if (ready.length === 0) return null;
  const slot = Math.floor(time / REEL_SLOT_MS);
  const intoSlot = time % REEL_SLOT_MS;
  return { image: ready[slot % ready.length], staticAmount: intoSlot < REEL_STATIC_MS ? 1 - intoSlot / REEL_STATIC_MS : 0 };
}

/** Names what a reel frame paints, or null while snow makes every frame different. */
export function reelKey(reel: ReelFrame, width: number, height: number) {
  const { image } = reel;
  if (!image || reel.staticAmount > 0) return null;
  const travel = reel.scroll === undefined ? 0
    : Math.max(image.naturalHeight * (width / image.naturalWidth) - height, 0) * reel.scroll;
  return `${image.src}@${Math.round(travel)}`;
}

function drawStatic(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, amount: number) {
  drawTvStatic(context, x, y, width, height, amount, performance.now());
}

function drawReel(context: CanvasRenderingContext2D, width: number, height: number, reel: ReelFrame) {
  const { image } = reel;
  if (!image) return;
  if (reel.scroll !== undefined) {
    // A page fills the width and scrolls like a visitor reading it. A short one fills the height.
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const drawWidth = image.naturalWidth * scale;
    const drawHeight = image.naturalHeight * scale;
    context.drawImage(image, (width - drawWidth) / 2, -(drawHeight - height) * reel.scroll, drawWidth, drawHeight);
  } else {
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const drawWidth = image.naturalWidth * scale;
    const drawHeight = image.naturalHeight * scale;
    context.drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
  }
  // Keep the picture in the set's blue signal so the label stays readable.
  context.fillStyle = "rgba(8, 28, 96, .5)";
  context.fillRect(0, 0, width, height);
  if (reel.staticAmount > 0) drawStatic(context, 0, 0, width, height, reel.staticAmount);
}

function drawScreen(canvas: HTMLCanvasElement, { label, subtitle, labelSize }: ScreenCard, time: number, reel: ReelFrame | null = null) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const { width, height } = canvas;
  const gradient = context.createRadialGradient(width / 2, height / 2, 10, width / 2, height / 2, width * 0.68);
  gradient.addColorStop(0, "#183ba8");
  gradient.addColorStop(0.68, "#0b246f");
  // The glass darkens the edges itself.
  gradient.addColorStop(1, "#071746");
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
  if (reel) drawReel(context, width, height, reel);

  if (time > 0) {
    const rollY = (time * 0.19) % height;
    context.fillStyle = "rgba(186, 186, 186, .055)";
    context.fillRect(0, rollY, width, 28);
  }

  context.textAlign = "center";
  context.shadowColor = "#2457ff";
  context.shadowBlur = 6;
  context.fillStyle = "#f8fafa";
  context.font = `700 ${labelSize}px monospace`;
  const visibleLabel = time > 0 && time < 260 ? scrambleScreenLabel(label, time) : label;
  context.fillText(visibleLabel, width / 2, height / 2 + labelSize * 0.14);
  context.shadowBlur = 3;
  context.fillStyle = "#d3dcdf";
  const subtitleSize = Math.round(labelSize * 0.32);
  context.font = `600 ${subtitleSize}px monospace`;
  context.textAlign = "left";
  // Clear of the tube's rounded corner.
  context.fillText(subtitle, 62, 50 + subtitleSize);

  context.shadowBlur = 0;
}

function drawScreenTransition(
  canvas: HTMLCanvasElement,
  source: HTMLCanvasElement,
  kind: ScreenTransitionKind,
  progress: number,
  reverse = false,
  hold = false,
) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const { width, height } = canvas;
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#02040b";
  context.fillRect(0, 0, width, height);

  const phase = reverse ? 1 - progress : progress;

  if (kind === "pinch") {
    const verticalProgress = Math.min(phase / 0.72, 1);
    const horizontalProgress = Math.max((phase - 0.72) / 0.28, 0);
    const drawHeight = Math.max(2, height * (1 - verticalProgress * 0.985));
    const drawWidth = Math.max(3, width * (1 - horizontalProgress * 0.94));
    const x = (width - drawWidth) / 2;
    const y = (height - drawHeight) / 2;
    context.globalAlpha = 1 - horizontalProgress * 0.82;
    context.drawImage(source, x, y, drawWidth, drawHeight);
    context.globalAlpha = 1;
    context.fillStyle = `rgba(248, 250, 250, ${0.25 + verticalProgress * 0.7})`;
    context.shadowColor = "#2457ff";
    context.shadowBlur = 18;
    context.fillRect(x, height / 2 - 1, drawWidth, 2);
    context.shadowBlur = 0;
    return;
  }

  if (kind === "signal-acquisition") {
    const noiseOpacity = hold ? 1 : reverse ? 1 - progress : progress;
    // The picture loses horizontal hold in slices as the signal goes, then drowns in snow.
    const slice = 24;
    for (let y = 0; y < height; y += slice) {
      const tear = (Math.random() - 0.5) * 70 * noiseOpacity * noiseOpacity;
      context.drawImage(source, 0, y, width, slice, tear, y, width, slice);
    }
    drawTvStatic(context, 0, 0, width, height, noiseOpacity, performance.now());
    context.globalAlpha = noiseOpacity;
    const bandY = ((progress * 2.8) % 1) * height;
    const band = context.createLinearGradient(0, bandY - 42, 0, bandY + 42);
    band.addColorStop(0, "rgba(248,250,250,0)");
    band.addColorStop(0.5, "rgba(248,250,250,.42)");
    band.addColorStop(1, "rgba(248,250,250,0)");
    context.fillStyle = band;
    context.fillRect(0, bandY - 42, width, 84);
    context.globalAlpha = 1;
    return;
  }

  const rollingPortion = 0.82;
  const rollProgress = Math.min(phase / rollingPortion, 1);
  const rollTurns = easeOutCubic(rollProgress) * 3;
  const wrappedOffset = -(rollTurns % 1) * height;
  const blankingProgress = Math.max((phase - rollingPortion) / (1 - rollingPortion), 0);

  context.globalAlpha = 1 - blankingProgress;
  context.drawImage(source, 0, wrappedOffset, width, height);
  context.drawImage(source, 0, wrappedOffset + height, width, height);

  const syncY = (wrappedOffset + height) % height;
  const blankingHeight = Math.max(12, height * 0.055);
  context.fillStyle = "rgba(2, 4, 11, .92)";
  context.fillRect(0, syncY - blankingHeight, width, blankingHeight);
  context.fillStyle = "rgba(248, 250, 250, .88)";
  context.shadowColor = "#2457ff";
  context.shadowBlur = 16;
  context.fillRect(0, syncY - 1, width, 2);
  context.shadowBlur = 0;
  context.globalAlpha = 1;
}

function scrambleScreenLabel(label: string, elapsed: number) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const resolved = Math.floor(Math.min(elapsed / 260, 1) * label.length);
  return label.split("").map((character, index) => {
    if (character === " " || index < resolved) return character;
    return alphabet[(index * 7 + Math.floor(elapsed / 28)) % alphabet.length];
  }).join("");
}

function easeInOutCubic(value: number) {
  return value < 0.5 ? 4 * value * value * value : 1 - Math.pow(-2 * value + 2, 3) / 2;
}

function easeOutCubic(value: number) {
  return 1 - Math.pow(1 - value, 3);
}
