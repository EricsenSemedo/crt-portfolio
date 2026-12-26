import { describe, expect, it } from "vitest";
import { BoxGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Group, ShaderChunk, ShaderLib } from "three";
import { addSetLights, lightSet } from "../setLight";

describe("the light on the sets", () => {
  it("finds its place in three's standard shader", () => {
    const shader = { uniforms: {}, fragmentShader: ShaderLib.physical.fragmentShader };
    addSetLights(shader, { setLightColor: { value: [] } });
    expect(shader.fragmentShader).toContain("RE_Direct(setLight");
    // The sheen on metal reads these from three's own code.
    for (const name of ["float metalnessFactor", "vec4 diffuseColor"]) {
      expect(ShaderLib.physical.fragmentShader + ShaderChunk.metalnessmap_fragment).toContain(name);
    }
    expect(shader.uniforms).toHaveProperty("setLightColor");
  });

  it("lights the case and leaves the picture alone", () => {
    const set = new Group();
    const shell = new MeshStandardMaterial();
    const picture = new MeshBasicMaterial();
    set.add(new Mesh(new BoxGeometry(), shell), new Mesh(new BoxGeometry(), picture));
    lightSet(set, "portfolio");
    expect(shell.customProgramCacheKey()).toBe("set-light");
    expect(picture.customProgramCacheKey()).not.toBe("set-light");
  });
});
