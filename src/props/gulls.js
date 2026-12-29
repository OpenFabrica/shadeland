import { InstanceStream, Mesh, setState } from '../core/gl.js';
import { clamp, lerp, rng, smoothstep, TAU } from '../core/math.js';

const ROOT = 0.04, WRIST = 0.42;
const HALF_SPAN = 0.68;

const VS = /* glsl */ `
#include <frame>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aSkin;
layout(location = 8) in vec4 iPlace;
layout(location = 9) in vec4 iPose;
layout(location = 10) in vec4 iFlap;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vRest;
out vec2 vSkin;
flat out vec3 vBird;
vec2 along(float a) { return vec2(cos(a), sin(a)); }
void main() {
  vec3 p = aPos, n = aNormal;
  float beat = iFlap.x, effort = iFlap.y;
  if (aSkin.x > .5) {
    float side = sign(p.x), s = abs(p.x);
    float arm = mix(.20, .12 + .60 * sin(beat), effort), hand = mix(-.10, .05 + .80 * sin(beat - .9), effort);
    vec2 q = vec2(${ROOT}, 0.) + min(s - ${ROOT}, ${WRIST - ROOT}) * along(arm) + max(s - ${WRIST}, 0.) * along(hand);
    float bend = mix(arm, hand, smoothstep(.32, .52, s));
    p = vec3(side * q.x, q.y + p.y, p.z);
    n = vec3(side * (n.x * cos(bend) - n.y * sin(bend)), n.x * sin(bend) + n.y * cos(bend), n.z);
  }
  p.y -= .05 * sin(beat) * effort;
  float pitch = iPose.y, bank = iPose.z;
  vec3 fwd = vec3(sin(iPose.x) * cos(pitch), sin(pitch), cos(iPose.x) * cos(pitch)), level = normalize(vec3(-fwd.z, 0., fwd.x)), top = cross(level, fwd);
  vec3 right = level * cos(bank) - top * sin(bank), up = top * cos(bank) + level * sin(bank);
  float away = distance(iPlace.xyz, uCamPos.xyz), size = iPlace.w * (1. + 1.1 * smoothstep(20., 130., away));
  vWorld = iPlace.xyz + (right * p.x + up * p.y + fwd * p.z) * size;
  vNormal = right * n.x + up * n.y + fwd * n.z;
  vRest = aPos;
  vSkin = aSkin;
  vBird = vec3(iPose.w, smoothstep(2.5, 6., away), size * uScreen.y / (uCamFwd.w * away));
  gl_Position = PROJECT;
}`;

const FS = /* glsl */ `
#include <noise>
#include <paint>
#include <gbuffer>
in vec3 vWorld;
in vec3 vNormal;
in vec3 vRest;
in vec2 vSkin;
flat in vec3 vBird;
const vec3 WHITE = vec3(.99, .98, .95), MANTLE = vec3(.62, .68, .75), TIP = vec3(.17, .19, .25), BILL = vec3(.96, .69, .25);
void main() {
  if (hash12(gl_FragCoord.xy) > vBird.y) discard;
  vec3 n = normalize(vNormal), toEye = normalize(uCamPos.xyz - vWorld), c = WHITE;
  float px = max(length(fwidth(vRest.xz)), 1e-4), near = smoothstep(.012, .004, px);
  if (vSkin.x > .5) {
    bool isTop = dot(n, toEye) > 0.;
    if (!isTop) n = -n;
    float s = abs(vRest.x), hand = smoothstep(${WRIST}, .6, s);
    c = isTop ? mix(MANTLE, WHITE, smoothstep(.80, .84, vSkin.y)) : mix(WHITE, vec3(.86, .89, .92), smoothstep(.3, .7, vSkin.y));
    float dark = smoothstep(.76, .80, s + vSkin.y * .05) * (isTop ? 1. : .75), mirror = smoothstep(.030, .018, abs(s - .93));
    c = mix(c, mix(TIP, WHITE, mirror), dark);
    float quill = abs(fract(s * 19. + vSkin.y * 1.2 * hand) - .5) / 19.;
    c = mix(c, c * vec3(.72, .75, .82), smoothstep(px, px * .3, quill) * near * smoothstep(.25, .5, vSkin.y));
  } else {
    c = mix(c, MANTLE, smoothstep(.025, .05, vRest.y) * smoothstep(.13, .08, vRest.z) * smoothstep(-.30, -.22, vRest.z));
    c = mix(c, BILL, smoothstep(.325, .335, vRest.z));
    c = mix(c, vec3(.82, .25, .18), smoothstep(.02, .012, length(vRest.yz - vec2(-.012, .375))) * near);
    float eye = length(vRest.yz - vec2(.022, .285));
    c = mix(c, TIP, smoothstep(.012 + px, .012 - px, eye));
  }
  float facing = dot(n, uSun.xyz), lit = smoothstep(-.1, .3, facing);
  c = washes(c * vec3(.72, .77, .90), c * vec3(.90, .93, .98), c * 1.04, facing * .5 + .5, 0.);
  writeSurface(sunTint(c, mix(.6, 1., lit)), n, .05 + .9 * vBird.x, .75 * smoothstep(25., 80., vBird.z));
}`;

function buildGull(gl) {
  const pos = [], normal = [], skin = [], index = [];
  const vertex = (p, n, isWing, across = 0) => {
    pos.push(...p);
    normal.push(...n);
    skin.push(isWing ? 1 : 0, across);
  };
  const stitch = (rows, columns, build) => {
    const first = pos.length / 3;
    for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) build(j, i);
    for (let j = 0; j < rows - 1; j++)
      for (let i = 0; i < columns - 1; i++) {
        const a = first + j * columns + i, b = a + 1, c = a + columns, d = c + 1;
        index.push(a, c, b, b, c, d);
      }
  };

  const BODY = [[0.42, 0.004, -0.014], [0.39, 0.016, -0.006], [0.335, 0.026, 0], [0.32, 0.052, 0.004], [0.27, 0.07, 0.008], [0.2, 0.066, 0.004], [0.12, 0.088, -0.004], [0.02, 0.104, -0.01], [-0.1, 0.094, -0.008], [-0.22, 0.062, 0], [-0.31, 0.03, 0.006], [-0.35, 0.006, 0.008]];
  const AROUND = 12;
  stitch(BODY.length, AROUND + 1, (j, i) => {
    const [z, r, y] = BODY[j], [z0, r0] = BODY[Math.max(j - 1, 0)], [z1, r1] = BODY[Math.min(j + 1, BODY.length - 1)];
    const a = (i / AROUND) * TAU, slope = (r1 - r0) / (z0 - z1), l = Math.hypot(1, slope);
    vertex([Math.cos(a) * r, Math.sin(a) * r * 0.92 + y, z], [Math.cos(a) / l, Math.sin(a) / l, slope / l], false);
  });
  stitch(3, 5, (j, i) => {
    const t = j / 2, across = i / 2 - 1;
    vertex([across * lerp(0.035, 0.125, t), 0.012 - 0.014 * across * across, lerp(-0.26, -0.47 + 0.025 * across * across, t)], [across * 0.1, 1, 0], false);
  });

  const STATIONS = [ROOT, 0.12, 0.22, 0.32, WRIST, 0.52, 0.64, 0.75, 0.85, 0.93, 1], CHORD = 5;
  const lead = (s) => (s < WRIST ? lerp(0.1, 0.2, smoothstep(0, 1, (s - ROOT) / (WRIST - ROOT))) : 0.2 - 0.36 * ((s - WRIST) / (1 - WRIST)) ** 1.5);
  const chord = (s) => (s < WRIST ? lerp(0.25, 0.22, s / WRIST) : 0.205 * (1 - ((s - WRIST) / (1 - WRIST)) ** 2.2) + 0.015);
  for (const side of [-1, 1])
    stitch(STATIONS.length, CHORD, (j, i) => {
      const s = STATIONS[j], t = i / (CHORD - 1), rise = 0.1 * chord(s);
      const tilt = (rise * Math.PI * Math.cos(Math.PI * t ** 0.7)) / chord(s), l = Math.hypot(1, tilt);
      vertex([side * s, rise * Math.sin(Math.PI * t ** 0.7), lead(s) - chord(s) * t], [0, 1 / l, tilt / l], true, t);
    });
  const attribute = (loc, size, values) => ({ loc, size, data: new Float32Array(values) });
  return new Mesh(gl, { attrs: [attribute(0, 3, pos), attribute(1, 3, normal), attribute(2, 2, skin)], index: new Uint16Array(index) });
}

const FLOCKS = 6;
const MAIN_BEACH_FLOCK = [70, -75];
const FLOCKS_APART = 36;
const COAST_LIMIT = 105;
const SHALLOWS = [-4, -1];
const CLEARANCE = 5;
const LOOK = 0.15;
const GRAVITY = 9.8;

export default async function create(ctx) {
  const { gl, terrain, params } = ctx;
  const mesh = buildGull(gl);
  const paint = ctx.program('gulls', VS, FS, { PROJECT: 'uViewProj * vec4(vWorld, 1.)' });
  const shadow = ctx.program('gulls-shadow', VS, 'void main() {}', { PROJECT: 'vec4((uShadowMat * vec4(vWorld, 1.)).xyz * 2. - 1., 1.)' });
  const stream = new InstanceStream(gl, [8, 9, 10]);
  let flocks = [], seed = null, isStale = true;

  function gather() {
    const rand = rng(terrain.seed * 331 + 17);
    flocks = [];
    for (let tries = 0; tries < 3000 && flocks.length < FLOCKS; tries++) {
      const anywhere = [lerp(-COAST_LIMIT, COAST_LIMIT, rand()), lerp(-COAST_LIMIT, COAST_LIMIT, rand())];
      const [x, z] = tries === 0 && terrain.seed === 1 ? MAIN_BEACH_FLOCK : anywhere;
      const h = terrain.heightAt(x, z);
      if (h < SHALLOWS[0] || h > SHALLOWS[1] || flocks.some((f) => Math.hypot(f.x - x, f.z - z) < FLOCKS_APART)) continue;
      flocks.push({
        x, z, radius: lerp(11, 19, rand()), turn: rand() < 0.5 ? -1 : 1, sway: rand() * TAU, altitude: null, clear: 0,
        gulls: Array.from({ length: 4 + Math.floor(rand() * 5) }, () => ({
          seed: rand(), phase: rand() * TAU, ring: lerp(0.6, 1.15, rand()), high: lerp(0, 6, rand()), speed: lerp(6, 8, rand()), size: HALF_SPAN * lerp(0.88, 1.1, rand()),
          swell: rand() * TAU, rise: rand() * TAU, mood: rand() * TAU,
        })),
      });
    }
  }
  function survey(flock) {
    const reach = flock.radius * 1.5 + 9;
    let top = params.tide;
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) top = Math.max(top, terrain.heightAt(flock.x + (i / 6) * reach, flock.z + (j / 6) * reach));
    flock.clear = top + CLEARANCE;
  }

  function positionAt(flock, gull, t) {
    const a = flock.turn * ((t * gull.speed) / flock.radius) + gull.phase, r = flock.radius * gull.ring * (1 + 0.22 * Math.sin(t * 0.11 + gull.swell));
    return [
      flock.x + 9 * Math.sin(t * 0.043 + flock.sway) + Math.cos(a) * r,
      flock.altitude + gull.high + 1.3 * Math.sin(t * 0.37 + gull.rise),
      flock.z + 9 * Math.cos(t * 0.037 + flock.sway) + Math.sin(a) * r,
    ];
  }
  function fly(flock, gull, t, offset) {
    const [a, b, c] = [positionAt(flock, gull, t - LOOK), positionAt(flock, gull, t), positionAt(flock, gull, t + LOOK)];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], ground = Math.hypot(vx, vz) || 1;
    const sideways = ((a[0] - 2 * b[0] + c[0]) * -vz + (a[2] - 2 * b[2] + c[2]) * vx) / ground / (LOOK * LOOK);
    const effort = smoothstep(-0.1, 0.5, Math.sin(t * 0.45 + gull.mood) + 0.3 * Math.sin(t * 1.1 + gull.swell));
    stream.data.set([
      ...b, gull.size * (1 - smoothstep(gull.seed * 0.7, gull.seed * 0.7 + 0.3, Math.max(ctx.daylight.night, params.rain, params.fog))),
      Math.atan2(vx, vz), Math.atan2(vy, ground), clamp(Math.atan(sideways / GRAVITY), -0.9, 0.9), gull.seed,
      (t * TAU * (2.4 + 0.5 * gull.seed) + gull.phase) % TAU, effort, 0, 0,
    ], offset);
  }

  terrain.onChange(({ height }) => (isStale ||= height));
  params.on((key) => (isStale ||= key === 'tide'));

  return {
    name: 'gulls',
    update(dt) {
      if (terrain.seed !== seed) {
        seed = terrain.seed;
        isStale = true;
        gather();
      }
      if (isStale) flocks.forEach(survey);
      isStale = false;
      stream.clear();
      for (const flock of flocks) {
        flock.altitude = flock.altitude === null || dt === 0 ? flock.clear : lerp(flock.clear, flock.altitude, Math.exp(-dt * 0.8));
        const first = stream.reserve(flock.gulls.length);
        flock.gulls.forEach((gull, k) => fly(flock, gull, ctx.time, (first + k) * stream.stride));
      }
      stream.upload();
    },
    drawShadow() {
      shadow.use();
      stream.draw(mesh, 0, stream.count);
    },
    drawOpaque() {
      setState(gl);
      paint.use();
      stream.draw(mesh, 0, stream.count);
    },
  };
}
