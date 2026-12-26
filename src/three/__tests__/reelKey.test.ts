import { describe, expect, it } from "vitest";
import { reelKey } from "../createPortfolioScene";

function image(src: string, naturalWidth: number, naturalHeight: number) {
  return { src, naturalWidth, naturalHeight } as HTMLImageElement;
}

describe("reelKey", () => {
  const page = image("profile.jpg", 960, 2028);

  it("keeps the same key while a picture holds still", () => {
    expect(reelKey({ image: page, scroll: 0, staticAmount: 0 }, 768, 432))
      .toBe(reelKey({ image: page, scroll: 0, staticAmount: 0 }, 768, 432));
  });

  it("changes once a page scrolls by a canvas pixel", () => {
    const top = reelKey({ image: page, scroll: 0, staticAmount: 0 }, 768, 432);
    expect(reelKey({ image: page, scroll: 0.002, staticAmount: 0 }, 768, 432)).not.toBe(top);
  });

  it("has no key during snow, so every snowy frame is painted", () => {
    expect(reelKey({ image: page, scroll: 0, staticAmount: 0.5 }, 768, 432)).toBeNull();
  });

  it("ignores scroll for a picture with nothing to scroll", () => {
    const card = image("contact.jpg", 960, 540);
    expect(reelKey({ image: card, scroll: 0.7, staticAmount: 0 }, 768, 432))
      .toBe(reelKey({ image: card, scroll: 0, staticAmount: 0 }, 768, 432));
  });
});
