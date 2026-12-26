import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ThreeCRTStage from "../ThreeCRTStage";
import { createPortfolioScene } from "../../three/createPortfolioScene";

vi.mock("../../three/createPortfolioScene", () => ({ createPortfolioScene: vi.fn() }));
let root: Root;
let host: HTMLDivElement;
let controller: ReturnType<typeof createPortfolioScene>;
beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  controller = {
    ready: Promise.resolve(),
    canvas: document.createElement("canvas"), resize: vi.fn(), render: vi.fn(),
    pick: vi.fn(), activateAt: vi.fn(), lookToward: vi.fn(), lookBy: vi.fn(), setHovered: vi.fn(),
    pickUpBall: vi.fn().mockReturnValue(true), moveBall: vi.fn(), releaseBall: vi.fn(), dropBall: vi.fn(),
    shootBall: vi.fn().mockResolvedValue({ made: true, streak: 2 }),
    focus: vi.fn().mockResolvedValue(undefined), reset: vi.fn().mockResolvedValue(undefined),
    transitionScreen: vi.fn().mockResolvedValue("completed"), setScreenEffectActive: vi.fn(), dispose: vi.fn(),
  };
  vi.mocked(createPortfolioScene).mockReturnValue(controller);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
});
it("stops rendering covered content and resumes without recreating the scene", async () => {
  await act(async () => root.render(<ThreeCRTStage onSelect={vi.fn()} />));
  act(() => vi.advanceTimersByTime(50));
  expect(controller.render).toHaveBeenCalled();
  await act(async () => root.render(<ThreeCRTStage onSelect={vi.fn()} paused />));
  vi.mocked(controller.render).mockClear();
  act(() => vi.advanceTimersByTime(100));
  expect(controller.render).not.toHaveBeenCalled();
  await act(async () => root.render(<ThreeCRTStage onSelect={vi.fn()} />));
  act(() => vi.advanceTimersByTime(50));
  expect(controller.render).toHaveBeenCalled();
  expect(createPortfolioScene).toHaveBeenCalledOnce();
});
it.each(["initialization", "context loss"])("keeps section navigation usable after %s failure", async (failure) => {
  const select = vi.fn();
  if (failure === "initialization") vi.mocked(createPortfolioScene).mockImplementationOnce(() => { throw new Error("No WebGL"); });
  await act(async () => root.render(<ThreeCRTStage onSelect={select} />));
  if (failure === "context loss") act(() => controller.canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true })));
  expect(host.querySelector(".is-unavailable")).not.toBeNull();
  act(() => host.querySelector("button")!.click());
  expect(select).toHaveBeenCalledWith("home");
});
it("does not continue a focus transition after unmount", async () => {
  let finish!: () => void;
  vi.mocked(controller.focus).mockReturnValue(new Promise<void>((resolve) => { finish = resolve; }));
  await act(async () => root.render(<ThreeCRTStage onSelect={vi.fn()} />));
  act(() => host.querySelector("button")!.click());
  act(() => root.unmount());
  root = createRoot(host);
  await act(async () => finish());
  expect(controller.transitionScreen).not.toHaveBeenCalled();
});

it.each(["focus", "screen"])("ignores an older requested channel while its %s transition finishes", async (phase) => {
  const complete = vi.fn();
  const select = vi.fn();
  let finish!: () => void;
  if (phase === "focus") {
    vi.mocked(controller.focus).mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
  } else {
    vi.mocked(controller.transitionScreen).mockImplementationOnce(() => new Promise((resolve) => { finish = () => resolve("completed"); }));
  }
  await act(async () => root.render(<ThreeCRTStage onSelect={select} requestedChannel="home" onRequestedFocusComplete={complete} />));
  await act(async () => root.render(<ThreeCRTStage onSelect={select} requestedChannel="portfolio" onRequestedFocusComplete={complete} />));
  await act(async () => finish());
  expect(controller.focus).toHaveBeenCalledWith("portfolio", false, false);
  expect(complete).toHaveBeenCalledExactlyOnceWith("portfolio");
  if (phase === "focus") expect(controller.transitionScreen).not.toHaveBeenCalledWith("home", false);
});

it("ignores an older overview reset after a channel is requested", async () => {
  let finish!: () => void;
  vi.mocked(controller.reset).mockReturnValue(new Promise<void>((resolve) => { finish = resolve; }));
  const overview = vi.fn();
  const select = vi.fn();
  const complete = vi.fn();
  await act(async () => root.render(<ThreeCRTStage onSelect={select} onOverviewComplete={overview} />));
  await act(async () => root.render(<ThreeCRTStage onSelect={select} requestedChannel="portfolio" onOverviewComplete={overview} onRequestedFocusComplete={complete} />));
  await act(async () => finish());
  expect(overview).not.toHaveBeenCalled();
  expect(complete).toHaveBeenCalledExactlyOnceWith("portfolio");
});

it("allows local selections after a superseded channel-button request", async () => {
  let finish!: () => void;
  vi.mocked(controller.focus).mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
  const select = vi.fn();
  const complete = vi.fn();
  await act(async () => root.render(<ThreeCRTStage onSelect={select} onRequestedFocusComplete={complete} />));
  act(() => host.querySelectorAll("button")[0].click());
  await act(async () => root.render(<ThreeCRTStage onSelect={select} requestedChannel="portfolio" onRequestedFocusComplete={complete} />));
  await act(async () => finish());
  expect(select).not.toHaveBeenCalled();
  expect(complete).toHaveBeenCalledExactlyOnceWith("portfolio");
  await act(async () => host.querySelectorAll("button")[2].click());
  await act(async () => host.querySelectorAll("button")[0].click());
  expect(select.mock.calls).toEqual([["contact"], ["home"]]);
});

it("acknowledges a routed channel that was already focused by a local selection", async () => {
  const select = vi.fn();
  const complete = vi.fn();
  await act(async () => root.render(<ThreeCRTStage onSelect={select} onRequestedFocusComplete={complete} />));
  await act(async () => host.querySelectorAll("button")[0].click());
  expect(select).toHaveBeenCalledExactlyOnceWith("home");
  await act(async () => root.render(<ThreeCRTStage onSelect={select} requestedChannel="home" onRequestedFocusComplete={complete} />));
  expect(complete).toHaveBeenCalledExactlyOnceWith("home");
  expect(controller.focus).toHaveBeenCalledOnce();
});


it("keeps the loader and routed transition waiting for actual scene readiness", async () => {
  let finish!: () => void;
  controller.ready = new Promise<void>((resolve) => { finish = resolve; });
  await act(async () => root.render(<ThreeCRTStage onSelect={vi.fn()} requestedChannel="home" />));
  expect(host.querySelector('[role="progressbar"]')).not.toBeNull();
  expect(controller.focus).not.toHaveBeenCalled();
  await act(async () => {
    vi.mocked(createPortfolioScene).mock.calls[0][0]?.onLoadingProgress?.({ settled: 3, total: 7 });
  });
  expect(host.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("3");
  await act(async () => finish());
  expect(host.querySelector('[role="progressbar"]')).toBeNull();
  expect(controller.focus).toHaveBeenCalledWith("home", false, false);
});

it("lets visitors continue through section navigation when loading stalls", async () => {
  controller.ready = new Promise<void>(() => {});
  const select = vi.fn();
  await act(async () => root.render(<ThreeCRTStage onSelect={select} />));
  expect(host.textContent).not.toContain("Continue without 3D");
  await act(async () => vi.advanceTimersByTime(10_000));
  const skip = [...host.querySelectorAll("button")].find(button => button.textContent === "Continue without 3D")!;
  await act(async () => skip.click());
  expect(host.querySelector('[role="progressbar"]')).toBeNull();
  expect(host.textContent).toContain("3D view unavailable");
  expect(controller.dispose).toHaveBeenCalledOnce();
  await act(async () => host.querySelector<HTMLButtonElement>("nav button")!.click());
  expect(select).toHaveBeenCalledWith("home");
});

it("falls back to section navigation if preparing the first frame fails", async () => {
  controller.ready = Promise.reject(new Error("Render failed"));
  await act(async () => root.render(<ThreeCRTStage onSelect={vi.fn()} />));
  expect(host.querySelector('[role="progressbar"]')).toBeNull();
  expect(host.querySelector(".is-unavailable")).not.toBeNull();
});

it("does not replay the zoom when the App re-renders between a click and its requested channel", async () => {
  const select = vi.fn();
  await act(async () => root.render(<ThreeCRTStage onSelect={select} onOverviewComplete={vi.fn()} quickTransition />));
  await act(async () => root.render(<ThreeCRTStage onSelect={select} onOverviewComplete={vi.fn()} />));
  vi.mocked(controller.reset).mockClear();
  await act(async () => host.querySelector("button")!.click());
  expect(select).toHaveBeenCalledWith("home");

  // The route changes first, handing the stage new callbacks before the requested channel catches up.
  const complete = vi.fn();
  await act(async () => root.render(<ThreeCRTStage onSelect={select} onRequestedFocusComplete={vi.fn()} quickTransition />));
  await act(async () => root.render(<ThreeCRTStage onSelect={select} requestedChannel="home" onRequestedFocusComplete={complete} quickTransition />));

  expect(controller.reset).not.toHaveBeenCalled();
  expect(controller.focus).toHaveBeenCalledOnce();
  expect(controller.transitionScreen).toHaveBeenCalledOnce();
  expect(complete).toHaveBeenCalledWith("home");
});

function pointer(type: string, pointerType: string, x: number, y: number) {
  const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
  Object.assign(event, { pointerId: 1, pointerType });
  return event;
}

it("turns the view toward the mouse and settles it when the mouse leaves", async () => {
  await act(async () => root.render(<ThreeCRTStage onSelect={vi.fn()} />));
  const canvas = host.querySelector(".three-stage__canvas")!;
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 200, height: 100 } as DOMRect);
  act(() => canvas.dispatchEvent(pointer("pointermove", "mouse", 200, 0)));
  expect(controller.lookToward).toHaveBeenLastCalledWith(1, 1);
  act(() => canvas.dispatchEvent(pointer("pointerout", "mouse", 300, 0)));
  expect(controller.lookToward).toHaveBeenLastCalledWith(0, 0);
  expect(controller.lookBy).not.toHaveBeenCalled();
});

it("turns the view with a touch drag without opening the TV under the finger", async () => {
  vi.mocked(controller.activateAt).mockReturnValue("home");
  await act(async () => root.render(<ThreeCRTStage onSelect={vi.fn()} />));
  const canvas = host.querySelector(".three-stage__canvas")!;
  act(() => {
    canvas.dispatchEvent(pointer("pointerdown", "touch", 100, 100));
    canvas.dispatchEvent(pointer("pointermove", "touch", 104, 100));
    canvas.dispatchEvent(pointer("pointermove", "touch", 140, 90));
    canvas.dispatchEvent(pointer("pointerup", "touch", 140, 90));
    canvas.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 140, clientY: 90 }));
  });
  expect(controller.lookBy).toHaveBeenCalledOnce();
  expect(controller.lookBy).toHaveBeenCalledWith(36, -10);
  expect(controller.lookToward).not.toHaveBeenCalled();
  expect(controller.focus).not.toHaveBeenCalled();
});

it("throws the ball with a drag that starts on it, and leaves the view alone", async () => {
  vi.mocked(controller.pick).mockReturnValue("basketball");
  await act(async () => root.render(<ThreeCRTStage onSelect={vi.fn()} />));
  const canvas = host.querySelector(".three-stage__canvas")!;
  act(() => {
    canvas.dispatchEvent(pointer("pointerdown", "touch", 100, 300));
    canvas.dispatchEvent(pointer("pointermove", "touch", 104, 260));
    canvas.dispatchEvent(pointer("pointermove", "touch", 110, 180));
    canvas.dispatchEvent(pointer("pointerup", "touch", 110, 180));
    canvas.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 110, clientY: 180 }));
  });
  expect(controller.pickUpBall).toHaveBeenCalledExactlyOnceWith(100, 300, expect.any(Number));
  expect(controller.moveBall).toHaveBeenLastCalledWith(110, 180, expect.any(Number));
  expect(controller.releaseBall).toHaveBeenCalledOnce();
  expect(controller.lookBy).not.toHaveBeenCalled();
  expect(controller.activateAt).not.toHaveBeenCalled();
});

it("bounces the ball with a tap", async () => {
  vi.mocked(controller.pick).mockReturnValue("basketball");
  vi.mocked(controller.activateAt).mockReturnValue("basketball");
  await act(async () => root.render(<ThreeCRTStage onSelect={vi.fn()} />));
  const canvas = host.querySelector(".three-stage__canvas")!;
  act(() => {
    canvas.dispatchEvent(pointer("pointerdown", "touch", 100, 300));
    canvas.dispatchEvent(pointer("pointerup", "touch", 103, 301));
    canvas.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 103, clientY: 301 }));
  });
  expect(controller.pickUpBall).not.toHaveBeenCalled();
  expect(controller.activateAt).toHaveBeenCalledWith(103, 301);
});

it("puts the ball down when the browser takes the touch away", async () => {
  vi.mocked(controller.pick).mockReturnValue("basketball");
  await act(async () => root.render(<ThreeCRTStage onSelect={vi.fn()} />));
  const canvas = host.querySelector(".three-stage__canvas")!;
  act(() => {
    canvas.dispatchEvent(pointer("pointerdown", "touch", 100, 300));
    canvas.dispatchEvent(pointer("pointermove", "touch", 100, 260));
    canvas.dispatchEvent(pointer("pointercancel", "touch", 100, 260));
  });
  expect(controller.dropBall).toHaveBeenCalledOnce();
  expect(controller.releaseBall).not.toHaveBeenCalled();
});

it("shoots from a button and reads the result out", async () => {
  await act(async () => root.render(<ThreeCRTStage onSelect={vi.fn()} />));
  const shoot = [...host.querySelectorAll("button")].find((button) => button.textContent === "Shoot the ball")!;
  await act(async () => shoot.click());
  expect(controller.shootBall).toHaveBeenCalledOnce();
  expect(host.querySelector('[aria-live="polite"]')?.textContent).toBe("It's in. 2 in a row.");
});
