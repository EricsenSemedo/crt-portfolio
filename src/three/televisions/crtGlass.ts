import { ShaderMaterial, type Texture, type Vector3 } from "three";

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vSurface;
  varying vec3 vFacing;

  void main() {
    vUv = uv;
    vec4 surface = modelMatrix * vec4(position, 1.0);
    vSurface = surface.xyz;
    // Television scales are even, so the model matrix turns normals correctly.
    vFacing = mat3(modelMatrix) * normal;
    gl_Position = projectionMatrix * viewMatrix * surface;
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uPicture;
  uniform float uAspect;
  uniform vec3 uLamp;
  varying vec2 vUv;
  varying vec3 vSurface;
  varying vec3 vFacing;

  // Line patterns fade out before they get finer than the screen can show, so they never shimmer.
  float visible(float cyclesPerPixel) {
    return 1.0 - smoothstep(0.26, 0.45, cyclesPerPixel);
  }

  float scanline(float y, float lines) {
    return 0.5 - 0.5 * cos(y * lines * 6.2831853);
  }

  void main() {
    vec2 fromMiddle = vUv * 2.0 - 1.0;

    // Barrel: the picture swells toward the viewer and runs a little past the edge of the glass.
    vec2 picture = fromMiddle * (1.0 + 0.032 * dot(fromMiddle, fromMiddle)) * 0.5 + 0.5;
    vec3 color = texture2D(uPicture, picture).rgb;
    vec2 inside = smoothstep(vec2(-0.004), vec2(0.004), picture) * smoothstep(vec2(-0.004), vec2(0.004), 1.0 - picture);
    color *= inside.x * inside.y;

    // Bloom: small copies of the picture are already blurred; squared, only bright parts spread.
    vec3 glow = 0.5 * (textureLod(uPicture, picture, 3.5).rgb + textureLod(uPicture, picture, 5.0).rgb);
    color += glow * glow * 0.55;
    float light = dot(color, vec3(0.2126, 0.7152, 0.0722));

    // Scanlines about four pixels apart at any distance, stepping between doublings of the count.
    float acrossY = max(length(vec2(dFdx(picture.y), dFdy(picture.y))), 1e-6);
    float level = clamp(log2(0.25 / (acrossY * 30.0)), 0.0, 3.0);
    float coarse = 30.0 * exp2(floor(level));
    float lines = mix(scanline(picture.y, coarse), scanline(picture.y, coarse * 2.0), smoothstep(0.0, 1.0, fract(level)));
    float lineDepth = 0.2 * (1.0 - 0.55 * clamp(light, 0.0, 1.0)) * visible(acrossY * coarse);
    color *= 1.0 + lineDepth * (0.5 - lines);

    // Phosphor stripes, red, green and blue, only near enough to tell them apart.
    float acrossX = max(length(vec2(dFdx(picture.x), dFdy(picture.x))), 1e-6);
    vec3 stripes = cos((picture.x * 300.0 + vec3(0.0, 0.3333, 0.6667)) * 6.2831853);
    color *= 1.0 + 0.16 * visible(acrossX * 300.0) * stripes;

    // The tube darkens toward its own rounded outline.
    vec2 fromCorner = abs(fromMiddle) * vec2(uAspect, 1.0) - vec2(uAspect, 1.0) + 0.24;
    float outline = length(max(fromCorner, 0.0)) + min(max(fromCorner.x, fromCorner.y), 0.0) - 0.24;
    color *= mix(0.16, 1.0, smoothstep(0.0, -0.17, outline));
    color *= 1.0 - 0.13 * dot(fromMiddle, fromMiddle);

    // The room in the glass: the lamp's glow, and a pale window behind the viewer. Both slide as the
    // view moves and hold still when it does.
    vec3 toEye = normalize(cameraPosition - vSurface);
    vec3 bounce = reflect(-toEye, normalize(vFacing));
    float lamp = max(dot(bounce, normalize(uLamp - vSurface)), 0.0);
    vec3 room = vec3(1.0, 0.62, 0.32) * (pow(lamp, 110.0) * 0.16 + pow(lamp, 14.0) * 0.022);
    vec2 behind = bounce.xy / max(bounce.z, 0.05);
    vec2 pane = abs(behind - vec2(0.36, 0.4)) - vec2(0.15, 0.09);
    room += vec3(0.62, 0.76, 1.0) * 0.03 * smoothstep(0.05, -0.05, max(pane.x, pane.y));
    // Glass catches a little more light where it curves away.
    room += vec3(0.5, 0.55, 0.65) * 0.02 * smoothstep(-0.09, -0.015, outline);

    gl_FragColor = vec4(color + room + vec3(0.0015, 0.0018, 0.0025), 1.0);
    #include <colorspace_fragment>
  }
`;

/** The front of a picture tube: one pass draws the picture, the tube's own marks and the room in the glass. */
export function createCrtGlass(picture: Texture, aspect: number, lamp: Vector3) {
  return new ShaderMaterial({
    name: "CrtGlass",
    vertexShader,
    fragmentShader,
    uniforms: { uPicture: { value: picture }, uAspect: { value: aspect }, uLamp: { value: lamp } },
  });
}
