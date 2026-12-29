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
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  PMREMGenerator,
  PointLight,
  Quaternion,
  Raycaster,
  Scene,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { PORTFOLIO_CHANNELS, type PortfolioChannelId } from "../data/channels";
import projects from "../data/projects";
import { createGarageExterior } from "./assets/createGarageExterior";
import { loadGarageStructure } from "./assets/loadGarageStructure";
import { containBasketball, createDoorJambColliders } from "./assets/garageBounds";
import { createGarageRoom } from "./assets/createGarageRoom";
import { createTelevisionPreview } from "./assets/createTelevisionPreview";
import { createTable, createTableColliders, TABLE_LAYOUT } from "./assets/createTable";
import { createWantedPoster } from "./assets/createWantedPoster";
import {
  getScreenTransitionDuration,
  getRandomScreenTransitionKind,
  type ScreenTransitionKind,
} from "./screenTransition";
import { disposeObjectTree } from "./disposeObjectTree";
import { drawTvStatic } from "../utils/tvStatic";
import { SceneLoadingTracker, type SceneLoadingProgress } from "./sceneLoading";
import { attachTelevisionScreen } from "./televisionScreen";
import {
  getCameraCoverDistance,
  getSceneLayout,
  scaleCoordinateAroundPivot,
  type SceneLayout,
} from "./responsiveScene";

export type ScreenTransitionResult = "completed" | "cancelled";

interface SceneAsset {
  group: Group;
  dispose: () => void;
}

interface TvAsset extends SceneAsset {
  screenAnchor: Object3D;
  screenPlane: Mesh;
  hoverLight: PointLight;
}

interface ChannelConfig {
  id: PortfolioChannelId;
  label: string;
  subtitle: string;
  asset: TvAsset;
  position: [number, number, number];
  rotationY: number;
  scale: number;
  tint: string;
}

interface ScreenDisplay {
  canvas: HTMLCanvasElement;
  texture: CanvasTexture;
  material: MeshBasicMaterial;
  lastFrame: number;
  hoverStartedAt: number;
  /** What the reel last painted, so an unchanged frame is neither redrawn nor uploaded again. */
  reelKey: string | null;
}

interface BasketballBody {
  group: Group;
  velocity: Vector3;
  radius: number;
  floorY: number;
  active: boolean;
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
const SCREEN_GLOW = 5;
const SCREEN_GLOW_HOVERED = 9;
// Fastest redraw while only the prompt bobs in an otherwise still room (about 30 frames a second).
const PROMPT_FRAME_MS = 32;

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
  sunlight.shadow.mapSize.set(1024, 1024);
  Object.assign(sunlight.shadow.camera, { left: -8, right: 8, top: 6, bottom: -6, near: 0.5, far: 80 });
  sunlight.shadow.bias = -0.001;
  sunlight.shadow.normalBias = 0.025;
  scene.add(ambient, lamp, sunlight, sunlight.target);

  const room = createGarageRoom();
  const table = createTable();
  table.group.position.set(0, TABLE_LAYOUT.topY, TABLE_LAYOUT.centerZ);
  // Pinned to the right-hand wall, in view of the overview and of a look that way.
  const wantedPoster = createWantedPoster();
  wantedPoster.group.position.set(4.66, 1.78, 0.35);
  wantedPoster.group.rotation.set(0, -Math.PI / 2, 0.03);
  wantedPoster.group.scale.setScalar(1.2);
  scene.add(room.group, table.group, wantedPoster.group);

  const channels: ChannelConfig[] = [
    {
      id: "home",
      label: PORTFOLIO_CHANNELS.home.title.toUpperCase(),
      subtitle: `CH ${PORTFOLIO_CHANNELS.home.number}`,
      asset: createTelevisionPreview("#aaa38e"),
      position: [-2.06, 0.11, -0.46],
      rotationY: 0.11,
      scale: 3.25,
      tint: "#aaa38e",
    },
    {
      id: "portfolio",
      label: PORTFOLIO_CHANNELS.portfolio.title.toUpperCase(),
      subtitle: `CH ${PORTFOLIO_CHANNELS.portfolio.number}`,
      asset: createTelevisionPreview("#8d958b"),
      position: [0, 0.11, -0.72],
      rotationY: 0,
      scale: 3.15,
      tint: "#8d958b",
    },
    {
      id: "contact",
      label: PORTFOLIO_CHANNELS.contact.title.toUpperCase(),
      subtitle: `CH ${PORTFOLIO_CHANNELS.contact.number}`,
      asset: createTelevisionPreview("#777d82"),
      position: [2.1, 0.11, -0.48],
      rotationY: -0.11,
      scale: 3.45,
      tint: "#777d82",
    },
  ];

  const displays = new Map<PortfolioChannelId, ScreenDisplay>();
  const hitTargets: Mesh[] = [];

  channels.forEach((channel) => {
    const { group, screenPlane, hoverLight } = channel.asset;
    group.position.set(...channel.position);
    group.rotation.y = channel.rotationY;
    group.scale.setScalar(channel.scale);
    screenPlane.userData.channelId = channel.id;
    hitTargets.push(screenPlane);
    hoverLight.intensity = SCREEN_GLOW;
    scene.add(group);

    const display = createScreenDisplay(channel.label, channel.subtitle);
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
  const basketballColliders = [...roomColliders];
  const basketballHitTargets: Object3D[] = [];
  let basketballBody: BasketballBody | null = null;
  let realisticTelevisions: Group | null = null;
  let isDisposed = false;
  // Seven assets, then the shader and texture warm-up, so the first visible frame does not stall.
  const loading = new SceneLoadingTracker(8, options.onLoadingProgress);
  const assetTasks: Promise<unknown>[] = [];
  const track = (task: Promise<unknown>) => { assetTasks.push(task); loading.track(task); };
  track(loadGarageStructure().then(garage => {
    if (!garage) return;
    if (isDisposed) garage.dispose();
    else {
      room.group.visible = false;
      scene.add(garage.group);
      importedResources.push(garage);
    }
  }));
  track(loadSunsetEnvironment(renderer, scene, () => isDisposed).then((environment) => {
    if (!environment) return;
    if (isDisposed) environment.dispose();
    else importedResources.push(environment);
  }));
  track(createGarageExterior().then((exterior) => {
    if (isDisposed) exterior.dispose();
    else {
      scene.add(exterior.group);
      importedResources.push(exterior);
    }
  }));
  track(loadWoodenTable().then((importedTable) => {
    if (!importedTable) return;
    if (isDisposed) importedTable.dispose();
    else {
      table.group.visible = false;
      scene.add(importedTable.group);
      importedResources.push(importedTable);
    }
  }));
  track(loadPlayStation2Model().then((playStation) => {
    if (!playStation) return;
    if (isDisposed) playStation.dispose();
    else {
      scene.add(playStation.group);
      importedResources.push(playStation);
    }
  }));
  track(loadRealisticTelevisions(channels, () => isDisposed).then((televisions) => {
    if (!televisions) return;
    if (isDisposed) televisions.dispose();
    else {
      realisticTelevisions = televisions.group;
      scene.add(televisions.group);
      applyResponsiveLayout(sceneLayout);
      updateCameraFraming();
      importedResources.push(televisions);
    }
  }));

  track(loadBasketballModel().then((basketball) => {
    if (!basketball) return;
    if (isDisposed) basketball.dispose();
    else {
      scene.add(basketball.group);
      importedResources.push(basketball);
      basketball.group.traverse((object) => {
        if (object instanceof Mesh) basketballHitTargets.push(object);
      });
      basketballBody = {
        group: basketball.group,
        velocity: new Vector3(),
        radius: 0.41,
        floorY: -0.68,
        active: false,
      };
      basketball.group.position.x = sceneLayout.ballStartX;
    }
  }));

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
    const textures = new Set<Texture>();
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
    interactionPrompt.sprite.position.x = 0;
    interactionPrompt.setLabel(
      window.matchMedia("(hover: none), (pointer: coarse)").matches
        ? "TAP A TV TO VIEW"
        : "CLICK A TV TO VIEW",
    );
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
    const delta = Math.min(Math.max((time - lastFrameTime) / 1000, 0), 0.033);
    lastFrameTime = time;
    if (basketballBody?.active) {
      updateBasketballPhysics(basketballBody, basketballColliders, delta);
      renderer.shadowMap.needsUpdate = true;
      needsFrame = true;
    }
    if (interactionPrompt.sprite.visible) {
      interactionPrompt.sprite.position.y = interactionPrompt.baseY + (motionPreference.matches ? 0 : Math.sin(time * 0.0032) * 0.07);
      interactionPrompt.material.opacity = 0.88 + (motionPreference.matches ? 0 : Math.sin(time * 0.0024) * 0.08);
      // The prompt's slow bob is all that moves in a still room; 30 frames a second carry it.
      if (!motionPreference.matches && time - lastDrawTime >= PROMPT_FRAME_MS) needsFrame = true;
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
        drawScreen(display.canvas, channel.label, channel.subtitle, time - display.hoverStartedAt, reelFor(hovered, time));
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
        drawScreen(display.canvas, channel.label, channel.subtitle, 0, reel);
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
    const televisionHit = raycaster.intersectObjects(hitTargets, false)[0];
    const basketballHit = raycaster.intersectObjects(basketballHitTargets, true)[0];
    if (basketballBody && basketballHit && (!televisionHit || basketballHit.distance < televisionHit.distance)) {
      return { id: "basketball" as const, hit: basketballHit };
    }
    return { id: (televisionHit?.object.userData.channelId as PortfolioChannelId | undefined) ?? null, hit: televisionHit };
  }

  function pick(clientX: number, clientY: number) {
    return pickHit(clientX, clientY).id;
  }

  function activateAt(clientX: number, clientY: number) {
    const { id, hit } = pickHit(clientX, clientY);
    if (id === "basketball" && basketballBody) {
      const ballCenter = basketballBody.group.getWorldPosition(new Vector3());
      const horizontalTap = MathUtils.clamp(
        (hit.point.x - ballCenter.x) / basketballBody.radius,
        -1,
        1,
      );
      basketballBody.velocity.set(-horizontalTap * 3.1, 5.2, -0.38);
      basketballBody.active = true;
      return "basketball";
    }
    return id;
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
        drawScreen(display.canvas, channel.label, channel.subtitle, 0, reelFor(channel.id, performance.now()));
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
    const screenPosition = channel.asset.screenPlane.getWorldPosition(new Vector3());
    const screenDirection = new Vector3(0, 0, 1).applyQuaternion(
      channel.asset.screenPlane.getWorldQuaternion(new Quaternion()),
    );
    channel.asset.screenPlane.geometry.computeBoundingBox();
    const localSize = channel.asset.screenPlane.geometry.boundingBox?.getSize(new Vector3()) ?? new Vector3(1, 1, 0);
    const worldScale = channel.asset.screenPlane.getWorldScale(new Vector3());
    const coverDistance = getCameraCoverDistance(
      localSize.x * Math.abs(worldScale.x),
      localSize.y * Math.abs(worldScale.y),
      camera.aspect,
      camera.fov,
    );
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
      drawScreen(display.canvas, channel.label, channel.subtitle, 0);
      display.texture.needsUpdate = true;
      display.reelKey = null;
    });
    needsFrame = true;
    isOverview = true;
    focusedChannel = null;
    interactionPrompt.sprite.visible = showPrompt;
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
      channel.position[0] = layout.channelX[index];
      channel.asset.group.position.x = layout.channelX[index];
      channel.asset.group.position.y = scaleCoordinateAroundPivot(
        channel.position[1],
        TABLE_LAYOUT.topY,
        layout.tvScale,
      );
      channel.asset.group.position.z = scaleCoordinateAroundPivot(
        channel.position[2],
        TABLE_LAYOUT.centerZ,
        layout.tvScale,
      );
      channel.asset.group.scale.setScalar(channel.scale * layout.tvScale);
    });
    realisticTelevisions?.children.forEach((television, index) => {
      television.position.x = layout.channelX[index];
      const desktopScale = television.userData.desktopScale as number | undefined ?? television.scale.x;
      const desktopY = television.userData.desktopY as number | undefined ?? television.position.y;
      const desktopZ = television.userData.desktopZ as number | undefined ?? television.position.z;
      television.userData.desktopScale = desktopScale;
      television.userData.desktopY = desktopY;
      television.userData.desktopZ = desktopZ;
      television.position.y = scaleCoordinateAroundPivot(desktopY, TABLE_LAYOUT.topY, layout.tvScale);
      television.position.z = scaleCoordinateAroundPivot(desktopZ, TABLE_LAYOUT.centerZ, layout.tvScale);
      television.scale.setScalar(desktopScale * layout.tvScale);
    });
    if (realisticTelevisions) {
      realisticTelevisions.updateWorldMatrix(true, true);
      basketballColliders.splice(roomColliders.length);
      realisticTelevisions.children.forEach((television) => {
        basketballColliders.push(new Box3().setFromObject(television));
      });
    }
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
    if (animation) animation.resolve();
    if (screenTransition) screenTransition.resolve("cancelled");
    displays.forEach((display) => {
      display.texture.dispose();
      display.material.dispose();
    });
    allAssets.forEach((asset) => asset.dispose());
    importedResources.forEach((resource) => resource.dispose());
    interactionPrompt.dispose();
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
    setHovered,
    focus,
    transitionScreen,
    setScreenEffectActive,
    reset,
    dispose,
  };
}

function updateBasketballPhysics(body: BasketballBody, colliders: Box3[], delta: number) {
  body.velocity.y -= 8.8 * delta;
  body.group.position.addScaledVector(body.velocity, delta);
  body.group.rotation.x += (body.velocity.z * delta) / body.radius;
  body.group.rotation.z -= (body.velocity.x * delta) / body.radius;

  colliders.forEach((collider) => resolveSphereBoxCollision(body, collider));

  if (body.group.position.y <= body.floorY) {
    body.group.position.y = body.floorY;
    if (Math.abs(body.velocity.y) > 0.42) body.velocity.y *= -0.54;
    else body.velocity.y = 0;
    const friction = Math.exp(-1.75 * delta);
    body.velocity.x *= friction;
    body.velocity.z *= friction;
  }

  containBasketball(body.group.position, body.velocity, body.radius);

  if (body.velocity.lengthSq() < 0.0025 && body.group.position.y === body.floorY) {
    body.velocity.set(0, 0, 0);
    body.active = false;
  }
}

function resolveSphereBoxCollision(body: BasketballBody, collider: Box3) {
  const closest = collider.clampPoint(body.group.position, new Vector3());
  const normal = body.group.position.clone().sub(closest);
  const distanceSquared = normal.lengthSq();
  if (distanceSquared >= body.radius * body.radius) return;

  const distance = Math.sqrt(distanceSquared);
  if (distance > 0.0001) normal.multiplyScalar(1 / distance);
  else {
    const distances = [
      { distance: body.group.position.x - collider.min.x, normal: new Vector3(-1, 0, 0) },
      { distance: collider.max.x - body.group.position.x, normal: new Vector3(1, 0, 0) },
      { distance: body.group.position.y - collider.min.y, normal: new Vector3(0, -1, 0) },
      { distance: collider.max.y - body.group.position.y, normal: new Vector3(0, 1, 0) },
      { distance: body.group.position.z - collider.min.z, normal: new Vector3(0, 0, -1) },
      { distance: collider.max.z - body.group.position.z, normal: new Vector3(0, 0, 1) },
    ];
    normal.copy(distances.reduce((nearest, candidate) => candidate.distance < nearest.distance ? candidate : nearest).normal);
  }

  body.group.position.addScaledVector(normal, body.radius - distance + 0.001);
  const velocityIntoSurface = body.velocity.dot(normal);
  if (velocityIntoSurface < 0) body.velocity.addScaledVector(normal, -1.58 * velocityIntoSurface);
  if (normal.y > 0.5) {
    body.velocity.x *= 0.94;
    body.velocity.z *= 0.94;
  }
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
    context.shadowColor = "#ffb347";
    context.shadowBlur = 18;
    context.fillStyle = "#f3ebdd";
    context.font = "600 46px monospace";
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

async function loadSunsetEnvironment(renderer: WebGLRenderer, scene: Scene, disposed: () => boolean) {
  const root = `${import.meta.env.BASE_URL}environments/`;
  const [hdrResult, skyResult] = await Promise.allSettled([
    new HDRLoader().loadAsync(root + "sunset-256.hdr"),
    // Decoded off the main thread; the flip happens in the decode, as TextureLoader's upload would.
    new ImageBitmapLoader().setOptions({ imageOrientation: "flipY" }).loadAsync(root + "sunset-4k.webp"),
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
  scene.backgroundIntensity = 0.32;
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

async function loadBasketballModel() {
  try {
    const result = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(
      `${import.meta.env.BASE_URL}models/basketball-cc0/basketball.glb`,
    );
    const group = result.scene;
    group.name = "Basketball-CC0";
    const modelSize = new Box3().setFromObject(group).getSize(new Vector3());
    const sourceDiameter = Math.max(modelSize.x, modelSize.y, modelSize.z);
    const displayDiameter = 0.82;
    group.scale.setScalar(displayDiameter / Math.max(sourceDiameter, 0.001));
    group.position.set(-2.88, -0.68, 1.4);
    group.rotation.set(0.12, -0.45, -0.18);
    group.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.castShadow = true;
      object.receiveShadow = true;
    });
    return {
      group,
      dispose: () => disposeObjectTree(group),
    };
  } catch {
    return null;
  }
}

async function loadWoodenTable() {
  try {
    const result = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(
      `${import.meta.env.BASE_URL}models/media-console/media-console.glb`,
    );
    const group = result.scene;
    group.name = "WalnutMediaConsole";
    // Built to TABLE_LAYOUT offline (scripts/build-media-console.py): floor at y = 0, centered.
    group.position.set(0, TABLE_LAYOUT.floorY, TABLE_LAYOUT.centerZ);
    group.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.castShadow = true;
      object.receiveShadow = true;
    });
    return { group, dispose: () => disposeObjectTree(group) };
  } catch {
    return null;
  }
}

async function loadPlayStation2Model() {
  try {
    const result = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(
      `${import.meta.env.BASE_URL}models/playstation2/playstation2.glb`,
    );
    const group = result.scene;
    group.name = "PlayStation2-Blendkit";
    group.updateMatrixWorld(true);
    const sourceBounds = new Box3().setFromObject(group);
    const sourceSize = sourceBounds.getSize(new Vector3());
    // Fit the console in the clear tabletop strip in front of the center TV.
    group.scale.setScalar(1.08 / Math.max(sourceSize.x, 0.001));
    group.updateMatrixWorld(true);
    const scaledBounds = new Box3().setFromObject(group);
    const scaledCenter = scaledBounds.getCenter(new Vector3());
    group.position.set(
      -scaledCenter.x,
      TABLE_LAYOUT.topY + 0.01 - scaledBounds.min.y,
      TABLE_LAYOUT.centerZ + TABLE_LAYOUT.halfDepth - 0.07 - scaledBounds.max.z,
    );
    group.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.castShadow = true;
      object.receiveShadow = true;
    });
    return { group, dispose: () => disposeObjectTree(group) };
  } catch {
    return null;
  }
}

async function loadRealisticTelevisions(channels: ChannelConfig[], disposed: () => boolean) {
  const group = new Group();
  let source: Group | null = null;
  const originalScreens = channels.map(({ asset }) => ({
    parent: asset.screenPlane.parent!, geometry: asset.screenPlane.geometry,
    position: asset.screenPlane.position.clone(), scale: asset.screenPlane.scale.clone(),
  }));
  function dispose() {
    const owned = new Group();
    owned.add(group);
    if (source) owned.add(source);
    disposeObjectTree(owned);
  }
  try {
    const result = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/television-01/television-01.gltf`);
    source = result.scene;
    if (disposed()) {
      dispose();
      return null;
    }
    group.name = "RealisticTelevisionLineup";
    channels.forEach((channel) => {
      const television = result.scene.clone(true);
      television.name = `RealisticTelevision-${channel.id}`;
      television.position.set(...channel.position);
      television.rotation.y = channel.rotationY;
      television.scale.setScalar(channel.scale);
      television.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        object.castShadow = true;
        object.receiveShadow = true;
        const sourceMaterials = Array.isArray(object.material) ? object.material : [object.material];
        const clonedMaterials = sourceMaterials.map((sourceMaterial) => {
          const cloned = sourceMaterial.clone();
          if ("color" in cloned && cloned.color instanceof Color) cloned.color.multiply(new Color(channel.tint));
          return cloned;
        });
        object.material = Array.isArray(object.material) ? clonedMaterials : clonedMaterials[0];
      });
      group.add(television);

      channel.asset.group.traverse((object) => {
        if (object instanceof Mesh && object !== channel.asset.screenPlane) object.visible = false;
      });
      const sourceMesh = television.getObjectByName("Television_01");
      if (!(sourceMesh instanceof Mesh)) throw new Error("Missing Television_01 mesh");
      attachTelevisionScreen(channel.asset.screenPlane, sourceMesh);
    });

    return {
      group,
      dispose,
    };
  } catch {
    channels.forEach(({ asset }, index) => {
      const original = originalScreens[index];
      if (asset.screenPlane.geometry !== original.geometry) asset.screenPlane.geometry.dispose();
      original.parent.add(asset.screenPlane);
      asset.screenPlane.geometry = original.geometry;
      asset.screenPlane.position.copy(original.position);
      asset.screenPlane.scale.copy(original.scale);
      asset.group.traverse((object) => { if (object instanceof Mesh) object.visible = true; });
    });
    dispose();
    return null;
  }
}

function createScreenDisplay(label: string, subtitle: string): ScreenDisplay {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 432;
  drawScreen(canvas, label, subtitle, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const material = new MeshBasicMaterial({ map: texture, toneMapped: false });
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
  home: { src: `${import.meta.env.BASE_URL}room/profile-preview.jpg`, offset: 0 },
  contact: { src: `${import.meta.env.BASE_URL}room/contact-preview.jpg`, offset: 4300 },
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
  const featured = ["pullworth", "heros-quest", "toonsync", "physics-grab", "derma", "dont-get-caught", "shadi", "grow-your-plant"];
  return featured.flatMap((id) => {
    const src = projects.find((project) => project.id === id)?.image;
    if (!src || /\.(webm|mp4)$/.test(src)) return [];
    const image = new Image();
    image.src = src;
    return [image];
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
    // A page fills the width and scrolls like a visitor reading it.
    const drawHeight = image.naturalHeight * (width / image.naturalWidth);
    context.drawImage(image, 0, -Math.max(drawHeight - height, 0) * reel.scroll, width, drawHeight);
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

function drawScreen(canvas: HTMLCanvasElement, label: string, subtitle: string, time: number, reel: ReelFrame | null = null) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const { width, height } = canvas;
  const gradient = context.createRadialGradient(width / 2, height / 2, 10, width / 2, height / 2, width * 0.68);
  gradient.addColorStop(0, "#183ba8");
  gradient.addColorStop(0.68, "#0b246f");
  gradient.addColorStop(1, "#050b22");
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
  context.font = "700 88px monospace";
  const visibleLabel = time > 0 && time < 260 ? scrambleScreenLabel(label, time) : label;
  context.fillText(visibleLabel, width / 2, height / 2 + 12);
  context.shadowBlur = 3;
  context.fillStyle = "#d3dcdf";
  context.font = "600 25px monospace";
  context.textAlign = "left";
  context.fillText(subtitle, 34, 42);

  context.shadowBlur = 0;
  context.fillStyle = "rgba(0, 18, 25, .16)";
  for (let y = 0; y < height; y += 6) context.fillRect(0, y, width, 1);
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
