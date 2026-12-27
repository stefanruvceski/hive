// The one shader that draws a sheet: on screen, for the printer and for a shared picture. All
// lengths are pixels of the page, so a small preview and the print come out the same.

export const vertexShader = `
attribute vec2 aCorner;
uniform mat3 uToClip;
uniform vec2 uMiddle;
uniform vec2 uHalf;
uniform vec2 uLean;
uniform float uPixel;
varying vec2 vAt;
void main() {
  // A pixel larger than the photo: its edge is smoothed there.
  vAt = aCorner * (uHalf + uPixel);
  vec2 leaning = vec2(vAt.x * uLean.x - vAt.y * uLean.y, vAt.x * uLean.y + vAt.y * uLean.x);
  gl_Position = vec4((uToClip * vec3(uMiddle + leaning, 1.0)).xy, 0.0, 1.0);
}
`;

export const fragmentShader = `
precision highp float;
varying vec2 vAt;
uniform vec2 uHalf;
uniform float uPixel;
uniform float uCorners;
uniform float uFrame;
uniform vec3 uFill;
uniform float uHasPhoto;
uniform sampler2D uPhoto;
uniform vec3 uU;
uniform vec3 uV;
uniform float uBrightness;
uniform float uContrast;
uniform float uHighlights;
uniform float uShadows;
uniform float uSaturation;
uniform float uWarmth;
uniform float uSharpness;
uniform float uVignette;
uniform mat3 uFilter;
uniform vec3 uLift;

const vec3 grey = vec3(0.2126, 0.7152, 0.0722);

vec3 photoAt(vec2 at) {
  vec3 point = vec3(at, 1.0);
  // One mip level sharper than the default: four samples a pixel already smooth it.
  return texture2D(uPhoto, vec2(dot(uU, point), dot(uV, point)), -1.0).rgb;
}

/** Four samples inside the pixel: large photos shrink cleanly. */
vec3 smoothPhoto(vec2 at) {
  float q = uPixel * 0.25;
  return (photoAt(at + vec2(-q, -q)) + photoAt(at + vec2(q, -q)) +
          photoAt(at + vec2(-q, q)) + photoAt(at + vec2(q, q))) * 0.25;
}

vec3 looked(vec2 at, vec2 half_) {
  vec3 c = smoothPhoto(at);
  if (uSharpness > 0.0) {
    float s = 1.5;
    vec3 around = (photoAt(at + vec2(s, 0.0)) + photoAt(at - vec2(s, 0.0)) +
                   photoAt(at + vec2(0.0, s)) + photoAt(at - vec2(0.0, s))) * 0.25;
    c = clamp(c + (c - around) * uSharpness * 1.6, 0.0, 1.0);
  }
  // A curve, not a shift: black stays black and white stays white.
  if (uBrightness != 0.0) c = pow(c, vec3(exp2(-uBrightness)));
  float light = dot(c, grey);
  float wanted = light + uShadows * 0.9 * light * pow(1.0 - light, 3.0) * 2.0
                       + uHighlights * 0.9 * (1.0 - light) * pow(light, 3.0) * 2.0;
  c *= clamp(wanted, 0.0, 1.0) / max(light, 0.001);
  c = (c - 0.5) * (1.0 + uContrast * 0.7) + 0.5;
  c *= vec3(1.0 + 0.16 * uWarmth, 1.0 + 0.02 * uWarmth, 1.0 - 0.18 * uWarmth);
  c = clamp(c, 0.0, 1.0);
  c = clamp(mix(vec3(dot(c, grey)), c, 1.0 + uSaturation), 0.0, 1.0);
  c = clamp(uFilter * c + uLift, 0.0, 1.0);
  float away = length(at / half_) / 1.4142;
  return c * (1.0 - uVignette * 0.75 * smoothstep(0.45, 1.05, away));
}

/** Pixels to the edge of a rounded rectangle; below zero inside. */
float edge(vec2 at, vec2 half_, float corners) {
  vec2 q = abs(at) - half_ + corners;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - corners;
}

void main() {
  // The caption: a picture with holes, laid over the sheet as it is.
  if (uHasPhoto > 1.5) {
    vec4 ink = texture2D(uPhoto, vAt / (2.0 * uHalf) + 0.5);
    gl_FragColor = vec4(ink.rgb * ink.a, ink.a);
    return;
  }
  float shown = clamp(0.5 - edge(vAt, uHalf, uCorners) / uPixel, 0.0, 1.0);
  vec3 color = uFill;
  if (uHasPhoto > 0.5) {
    vec2 inner = uHalf - uFrame;
    float inside = clamp(0.5 - edge(vAt, inner, max(uCorners - uFrame, 0.0)) / uPixel, 0.0, 1.0);
    color = mix(uFill, looked(vAt, inner), uFrame > 0.0 ? inside : 1.0);
  }
  gl_FragColor = vec4(color, 1.0) * shown;
}
`;
