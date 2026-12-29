import { InstanceStream, Mesh, setState } from '../core/gl.js';
import { clamp, TAU } from '../core/math.js';
import { pixelsPerMetre } from './beach.js';

const WALL = 0, THATCH = 1, WOOD = 2, GLASS = 3, DOOR = 4, TRIM = 5, STONE = 6, TILE = 7, TREAD = 8;

const VS = /* glsl */ `
#include <frame>
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec4 aSkin;
layout(location = 8) in vec4 iPlace;
layout(location = 9) in vec4 iSize;
layout(location = 10) in vec4 iWall;
layout(location = 11) in vec4 iRoof;
out vec3 vWorld;
out vec3 vNormal;
out vec2 vSkin;
out float vHigh;
flat out float vPart;
flat out float vSeed;
flat out vec3 vWall;
flat out vec3 vRoof;
vec3 turned(vec3 p) { return vec3(iSize.y * p.x + iSize.z * p.z, p.y, iSize.y * p.z - iSize.z * p.x); }
void main() {
  vec3 local = aPos * iSize.x;
  if (aSkin.w > .5) local.y = -iSize.w;
  vWorld = iPlace.xyz + turned(local);
  vNormal = turned(aNormal);
  vSkin = aSkin.yz * iSize.x;
  if (aSkin.w > .5) vSkin.y = aPos.y * iSize.x - local.y;
  vHigh = local.y;
  vPart = aSkin.x;
  vSeed = iPlace.w;
  vWall = iWall.rgb;
  vRoof = iRoof.rgb;
  gl_Position = PROJECT;
}`;

const FS = /* glsl */ `
#include <fractal>
#include <paint>
#include <shadow>
#include <gbuffer>
in vec3 vWorld;
in vec3 vNormal;
in vec2 vSkin;
in float vHigh;
flat in float vPart;
flat in float vSeed;
flat in vec3 vWall;
flat in vec3 vRoof;
bool is(int part) { return int(vPart + .5) == part; }
float seam(float rows, float wide, float px) { return smoothstep(px * 1.3, px * .3, abs(fract(rows + .5) - .5) * wide) * smoothstep(3., 9., wide / px); }

vec3 boards(vec3 c, float across, float along, float wide, float px, vec4 brush) {
  float row = floor(across / wide), joint = along / 2.3 + hash11(row + 7.);
  float own = hash12(vec2(row, floor(joint)) + floor(vSeed * 91.));
  c *= 1. + (own - .5) * .16 * smoothstep(2., 6., wide / px);
  float grain = texture(uDabTex, vec2(along * .22, across * 2.1) + own).a - .5;
  c *= 1. + grain * .22 * smoothstep(.03, .008, px) + brush.x * .16;
  return mix(c, c * vec3(.52, .47, .52), max(seam(across / wide, wide, px), seam(joint, 2.3, px)) * .75);
}
vec3 thatch(vec3 c, vec2 p, float px, vec4 brush) {
  float ragged = (texture(uDabTex, vec2(p.x * .9, .3)).r - .5) * .22, row = (p.y + ragged) / .46, at = fract(row);
  float strands = texture(uDabTex, vec2(p.x * 1.7, p.y * .16) + floor(row) * .31).a - .5;
  float fine = texture(uDabTex, vec2(p.x * 6.1, p.y * .5) + floor(row) * .17).a - .5;
  c *= 1. + strands * .55 + fine * .45 * smoothstep(.02, .005, px) + brush.y * .18;
  c = mix(c, c * vec3(.60, .52, .50), smoothstep(.72, 1., at) * smoothstep(3., 9., .46 / px));
  return mix(c, c * vec3(1.14, 1.12, 1.02), smoothstep(.30, .02, at) * .6);
}
vec3 tiles(vec3 c, vec2 p, float px, vec4 brush) {
  float row = floor(p.y / .3), across = p.x / .26 + .5 * mod(row, 2.), at = fract(p.y / .3), side = fract(across) - .5;
  float own = hash12(vec2(floor(across), row) + floor(vSeed * 57.)), seen = smoothstep(3., 9., .26 / px);
  c *= 1. + (own - .5) * .34 * seen + brush.x * .2;
  c *= mix(1., 1.12 - .5 * side * side * 4. * .5, seen);
  float lip = at - side * side * .9;
  c = mix(c, c * vec3(.50, .42, .48), smoothstep(.16, .04, abs(lip)) * seen * .8);
  return mix(c, c * vec3(.62, .52, .56), smoothstep(.42, .5, abs(side)) * seen * .7);
}
vec3 masonry(vec3 c, vec2 p, float px, vec4 brush, Patch s) {
  vec4 cells = fineCells(s, .34, 1.);
  c *= 1. + cells.y * .3 + brush.x * .2;
  return mix(c, c * vec3(.55, .54, .62), cells.x * .8);
}

void main() {
  vec3 n = normalize(vNormal), l = uSun.xyz;
  Patch s = patchOf(vSkin);
  vec4 brush = fineDabs(s, 2.4);
  float facing = dot(n, l), lit = smoothstep(-.02, .22, facing) * sunShadow(vWorld, n), ink = .85, px = s.px;
  vec3 c;
  if (is(${WALL})) c = boards(vWall, vSkin.y, vSkin.x, .19, px, brush);
  else if (is(${THATCH})) { c = thatch(vRoof, vSkin, px, brush); ink = .7; }
  else if (is(${TILE})) { c = tiles(vRoof, vSkin, px, brush); ink = .8; }
  else if (is(${WOOD})) c = boards(vec3(.70, .55, .41), vSkin.x, vSkin.y, .15, px, brush);
  else if (is(${TREAD})) c = boards(vec3(.88, .74, .56), vSkin.y, vSkin.x, .2, px, brush);
  else if (is(${DOOR})) c = boards(mix(vRoof, vec3(.25, .47, .50), .72), vSkin.x, vSkin.y, .17, px, brush);
  else if (is(${STONE})) c = masonry(vec3(.78, .74, .68), vSkin, px, brush, s);
  else if (is(${TRIM})) { c = vec3(.97, .93, .84) * (1. + brush.x * .1); ink = .5; }
  else {
    float gleam = smoothstep(.02, -.02, abs(fract((vSkin.x + vSkin.y) * .9 + vSeed) - .5) - .16);
    c = mix(vec3(.20, .34, .42), vec3(.52, .72, .78), gleam * (.35 + .5 * lit) + brush.y * .3);
    ink = .4;
  }
  float tone = clamp(facing * .5 + .5, 0., 1.) * mix(.72, 1., lit) + brush.x * .08;
  c = washes(c * vec3(.86, .84, .88), c * vec3(.96, .95, .96), c * vec3(1.05, 1.03, .98), tone, brush.y);
  float damp = smoothstep(.55, .05, vWorld.y - uWave.x + brush.x * .5) * step(vHigh, 0.);
  c = mix(c, c * vec3(.56, .62, .58), damp);
  c *= mix(1., .82, smoothstep(0., -.6, vHigh));
  vec3 seen = sunTint(c, mix(.62, 1., lit));
  if (is(${GLASS})) seen = mix(seen, glowing(mix(vec3(1., .70, .32), vec3(1., .86, .56), smoothstep(-.3, .3, brush.y))), uSky.w * step(.2, fract(vSeed * 13.3)));
  writeSurface(seen, n, .05 + .9 * fract(vSeed * 7.31 + vPart * .117), ink * (1. - .3 * uPaint.w));
}`;

const Y = [0, 1, 0];
const minus = (a, b) => a.map((v, i) => v - b[i]);
const plus = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const inner = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const span = (a, b) => Math.hypot(...minus(a, b));

class Carpentry {
  pos = [];
  normal = [];
  skin = [];
  index = [];

  corner(p, n, part, u, v, isGrounded) {
    this.pos.push(...p);
    this.normal.push(...n);
    this.skin.push(part, u, v, isGrounded ? 1 : 0);
  }

  quad([a, b, c, d], outward, part, { isGrounded = false, u = 0, normals = null } = {}) {
    const e = minus(c, a), f = minus(d, b), cross = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const sign = inner(cross, outward) < 0 ? -1 : 1, l = Math.hypot(...cross) * sign, n = cross.map((v) => v / l), first = this.pos.length / 3;
    const wide = Math.max(span(a, b), span(d, c)), high = (span(a, d) + span(b, c)) / 2, inset = (wide - span(d, c)) / 2;
    this.corner(a, normals?.[0] ?? n, part, u, 0, isGrounded);
    this.corner(b, normals?.[1] ?? n, part, u + wide, 0, isGrounded);
    this.corner(c, normals?.[1] ?? n, part, u + wide - inset, high, false);
    this.corner(d, normals?.[0] ?? n, part, u + inset, high, false);
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  block([x, y, z], [w, h, d], part, { yaw = 0, isGrounded = false } = {}) {
    const right = [Math.cos(yaw), 0, -Math.sin(yaw)], out = [Math.sin(yaw), 0, Math.cos(yaw)];
    const at = (i, j, k) => plus(plus([x, y + (j * h) / 2, z], right, (i * w) / 2), out, (k * d) / 2);
    const back = (v) => v.map((t) => -t);
    this.quad([at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1)], out, part, { isGrounded });
    this.quad([at(1, -1, -1), at(-1, -1, -1), at(-1, 1, -1), at(1, 1, -1)], back(out), part, { isGrounded });
    this.quad([at(1, -1, 1), at(1, -1, -1), at(1, 1, -1), at(1, 1, 1)], right, part, { isGrounded });
    this.quad([at(-1, -1, -1), at(-1, -1, 1), at(-1, 1, 1), at(-1, 1, -1)], back(right), part, { isGrounded });
    this.quad([at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1)], Y, part);
    if (!isGrounded) this.quad([at(-1, -1, -1), at(1, -1, -1), at(1, -1, 1), at(-1, -1, 1)], [0, -1, 0], part);
  }

  post(x, z, top, thick) {
    this.block([x, top - 0.05, z], [thick, 0.1, thick], WOOD, { isGrounded: true });
  }

  steps(z, count = 4) {
    for (let k = 0; k < count; k++) {
      const top = -0.05 - k * 0.05, ahead = z + 0.03 + k * 0.075;
      this.block([0, top, ahead], [0.28, 0.022, 0.085], TREAD);
      for (const side of [-1, 1]) this.block([side * 0.115, top - 0.03, ahead], [0.024, 0.04, 0.05], WOOD, { isGrounded: true });
    }
  }

  window([x, y, z], yaw, w, h, hasShutters = false) {
    const right = [Math.cos(yaw), 0, -Math.sin(yaw)], out = [Math.sin(yaw), 0, Math.cos(yaw)];
    const at = (across, up, ahead) => plus(plus([x, y + up, z], right, across), out, ahead);
    this.block(at(0, 0, 0.004), [w, h, 0.012], GLASS, { yaw });
    for (const side of [-1, 1]) {
      this.block(at(side * (w / 2 + 0.007), 0, 0.01), [0.018, h + 0.03, 0.026], TRIM, { yaw });
      if (hasShutters) this.block(at(side * (w / 2 + 0.05), 0, 0.008), [0.062, h + 0.01, 0.014], DOOR, { yaw });
    }
    this.block(at(0, h / 2 + 0.007, 0.01), [w, 0.018, 0.026], TRIM, { yaw });
    this.block(at(0, -h / 2 - 0.009, 0.016), [w + 0.05, 0.02, 0.042], TRIM, { yaw });
    this.block(at(0, 0, 0.012), [0.01, h, 0.012], TRIM, { yaw });
    this.block(at(0, 0, 0.012), [w, 0.01, 0.012], TRIM, { yaw });
  }

  door([x, y, z], w, h) {
    this.block([x, y + h / 2, z + 0.006], [w, h, 0.014], DOOR);
    for (const side of [-1, 1]) this.block([x + side * (w / 2 + 0.008), y + h / 2, z + 0.01], [0.02, h + 0.02, 0.028], TRIM);
    this.block([x, y + h + 0.01, z + 0.01], [w + 0.036, 0.02, 0.03], TRIM);
    this.block([x + w * 0.33, y + h * 0.48, z + 0.018], [0.012, 0.012, 0.018], TRIM);
  }

  railing(from, to, z) {
    const mid = (from + to) / 2, wide = to - from, count = Math.max(1, Math.round(wide / 0.075));
    this.block([mid, 0.165, z], [wide, 0.018, 0.024], WOOD);
    for (let k = 0; k < count; k++) this.block([from + ((k + 0.5) * wide) / count, 0.08, z], [0.012, 0.16, 0.012], WOOD);
  }

  roofSheet([a, b, c, d], outward, part, thick) {
    const low = (p) => [p[0], p[1] - thick, p[2]], down = plus([0, -1, 0], outward, 0.2);
    this.quad([a, b, c, d], outward, part);
    this.quad([low(a), low(b), b, a], outward, part);
    this.quad([low(a), low(b), low(c), low(d)], down, WOOD);
  }

  mesh(gl) {
    const attribute = (loc, size, values) => ({ loc, size, data: new Float32Array(values) });
    return new Mesh(gl, { attrs: [attribute(0, 3, this.pos), attribute(1, 3, this.normal), attribute(2, 4, this.skin)], index: new Uint16Array(this.index) });
  }
}

function stiltHut() {
  const c = new Carpentry();
  c.block([0, -0.02, 0.03], [1, 0.04, 0.94], WOOD);
  for (const x of [-0.45, 0, 0.45]) for (const z of [-0.39, 0.03, 0.45]) c.post(x, z, -0.02, 0.045);
  c.block([0, 0.23, -0.1], [0.84, 0.46, 0.6], WALL);
  for (const x of [-0.46, 0.46]) c.block([x, 0.23, 0.46], [0.034, 0.46, 0.034], WOOD);
  c.railing(-0.44, -0.15, 0.465);
  c.railing(0.15, 0.44, 0.465);
  for (const x of [-0.15, 0.15]) c.block([x, 0.09, 0.465], [0.026, 0.19, 0.026], WOOD);
  c.door([0, 0, 0.2], 0.15, 0.31);
  for (const x of [-0.26, 0.26]) c.window([x, 0.22, 0.2], 0, 0.14, 0.15);
  c.window([0.42, 0.22, -0.1], TAU / 4, 0.18, 0.15);
  c.window([-0.42, 0.22, -0.1], -TAU / 4, 0.18, 0.15);
  c.window([0, 0.22, -0.4], TAU / 2, 0.18, 0.15);
  c.steps(0.5);
  const y = 0.46, a = [-0.6, y, 0.6], b = [0.6, y, 0.6], d = [0.6, y, -0.54], e = [-0.6, y, -0.54], left = [-0.2, 0.92, 0.02], right = [0.2, 0.92, 0.02];
  c.roofSheet([a, b, right, left], [0, 1, 1], THATCH, 0.06);
  c.roofSheet([d, e, left, right], [0, 1, -1], THATCH, 0.06);
  c.roofSheet([b, d, right, right], [1, 1, 0], THATCH, 0.06);
  c.roofSheet([e, a, left, left], [-1, 1, 0], THATCH, 0.06);
  c.block([0, 0.925, 0.02], [0.46, 0.045, 0.07], WOOD);
  return { carpentry: c, high: 0.96 };
}

function gabledCottage() {
  const c = new Carpentry(), x = 0.45, z = 0.33, eaves = 0.44, ridge = 0.8;
  c.block([0, -0.03, 0], [0.96, 0.06, 0.72], STONE, { isGrounded: true });
  c.block([0, eaves / 2, 0], [2 * x, eaves, 2 * z], WALL);
  for (const side of [-1, 1]) c.quad([[side * x, eaves, z], [side * x, eaves, -z], [side * x, ridge - 0.01, 0], [side * x, ridge - 0.01, 0]], [side, 0, 0], WALL);
  const w = 0.53, reach = 0.44, low = ridge - ((ridge - eaves) * reach) / z + 0.03, top = ridge + 0.03;
  c.roofSheet([[-w, low, reach], [w, low, reach], [w, top, 0], [-w, top, 0]], [0, 1, 1], TILE, 0.035);
  c.roofSheet([[w, low, -reach], [-w, low, -reach], [-w, top, 0], [w, top, 0]], [0, 1, -1], TILE, 0.035);
  for (const side of [-1, 1])
    for (const front of [-1, 1]) {
      const foot = [side * w, low, front * reach], peak = [side * w, top, 0], down = (p) => [p[0], p[1] - 0.045, p[2]];
      c.quad([down(foot), foot, peak, down(peak)], [side, 0, 0], TRIM);
    }
  c.block([0, top + 0.004, 0], [2 * w, 0.03, 0.05], TILE);
  c.block([0.27, 0.8, -0.13], [0.11, 0.32, 0.11], STONE);
  c.block([0.27, 0.97, -0.13], [0.135, 0.03, 0.135], STONE);
  c.door([0, 0, z], 0.14, 0.31);
  for (const side of [-1, 1]) {
    c.window([side * 0.27, 0.22, z], 0, 0.11, 0.15, true);
    c.window([side * x, 0.22, 0], (side * TAU) / 4, 0.13, 0.15, true);
    c.window([side * 0.22, 0.22, -z], TAU / 2, 0.11, 0.15, true);
  }
  c.steps(0.36, 3);
  return { carpentry: c, high: 1 };
}

function roundHut() {
  const c = new Carpentry(), sides = 20, r = 0.4, z = 0.02;
  const rim = (k, radius, y) => [Math.sin((k / sides) * TAU) * radius, y, Math.cos((k / sides) * TAU) * radius + z];
  const out = (k, up) => {
    const l = Math.hypot(1, up);
    return [Math.sin((k / sides) * TAU) / l, up / l, Math.cos((k / sides) * TAU) / l];
  };
  for (let k = 0; k < sides; k++) {
    const flank = [out(k, 0), out(k + 1, 0)], slope = [out(k, 0.95), out(k + 1, 0.95)], mid = out(k + 0.5, 0), arc = TAU / sides;
    const ring = (radius, y0, y1, part) => c.quad([rim(k, radius, y0), rim(k + 1, radius, y0), rim(k + 1, radius, y1), rim(k, radius, y1)], mid, part, { normals: flank, u: k * arc * radius });
    ring(r, 0, 0.44, WALL);
    ring(0.51, -0.045, 0, WOOD);
    ring(0.57, 0.36, 0.42, THATCH);
    ring(0.07, 0.95, 1, WOOD);
    c.quad([rim(k, 0.51, 0), rim(k + 1, 0.51, 0), rim(k + 1, 0.3, 0), rim(k, 0.3, 0)], Y, WOOD);
    c.quad([rim(k, 0.57, 0.42), rim(k + 1, 0.57, 0.42), rim(k + 1, 0.05, 0.97), rim(k, 0.05, 0.97)], plus(mid, Y), THATCH, { normals: slope, u: k * arc * 0.57 });
    c.quad([rim(k, 0.57, 0.36), rim(k + 1, 0.57, 0.36), rim(k + 1, 0.38, 0.42), rim(k, 0.38, 0.42)], [0, -1, 0], WOOD);
    c.quad([rim(k, 0.07, 1), rim(k + 1, 0.07, 1), [0, 1.03, z], [0, 1.03, z]], Y, WOOD);
    if (k % 4 === 2) c.post(rim(k, 0.45, 0)[0], rim(k, 0.45, 0)[2], -0.02, 0.05);
  }
  c.post(0, z, -0.02, 0.07);
  c.door([0, 0, z + r - 0.004], 0.15, 0.31);
  for (const turn of [0.17, -0.17, 0.33, -0.33, 0.5]) c.window([Math.sin(turn * TAU) * (r - 0.004), 0.22, Math.cos(turn * TAU) * (r - 0.004) + z], turn * TAU, 0.13, 0.14);
  c.steps(0.53);
  return { carpentry: c, high: 1.03 };
}

const BUILDS = [stiltHut, gabledCottage, roundHut];
export const HOUSE_STYLES = BUILDS.length;

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const WALL_PAINTS = ['#f4ead4', '#e9ab92', '#96c6bd', '#f1d08a', '#a3c3d4', '#d9b894'].map(rgb);
const THATCH_PAINTS = ['#d2ab6a', '#c49a62', '#dcbd80'].map(rgb);
const TILE_PAINTS = ['#c9694c', '#b8574a', '#4f8f95'].map(rgb);

const FOOTPRINT = 0.5;
const ABOVE_GROUND = 0.06;
const ABOVE_SEA = 0.9;
const INTO_GROUND = 0.4;

export function groundUnderHouse(terrain, x, z, scale) {
  let high = -Infinity, low = Infinity;
  for (let i = -2; i <= 2; i++)
    for (let j = -2; j <= 2; j++) {
      const h = terrain.heightAt(x + (i / 2) * FOOTPRINT * scale, z + (j / 2) * FOOTPRINT * scale);
      high = Math.max(high, h);
      low = Math.min(low, h);
    }
  return { high, low };
}

export function houseFloor({ terrain, params }, { x, z, scale }) {
  return Math.max(groundUnderHouse(terrain, x, z, scale).high + ABOVE_GROUND * scale, params.tide + ABOVE_SEA);
}

export default async function create(ctx) {
  const { gl, terrain, params, scatter } = ctx;
  const styles = BUILDS.map((build) => {
    const { carpentry, high } = build();
    return { mesh: carpentry.mesh(gl), high, houses: [], seen: { first: 0, count: 0 }, casting: { first: 0, count: 0 } };
  });
  const paint = ctx.program('houses', VS, FS, { PROJECT: 'uViewProj * vec4(vWorld, 1.)' });
  const shadow = ctx.program('houses-shadow', VS, 'void main() {}', { PROJECT: 'vec4((uShadowMat * vec4(vWorld, 1.)).xyz * 2. - 1., 1.)' });
  const stream = new InstanceStream(gl, [8, 9, 10, 11]);
  let isStale = true, version = -1;

  function seat(item) {
    const { x, z, scale, yaw, seed } = item, { low } = groundUnderHouse(terrain, x, z, scale);
    const floor = houseFloor(ctx, item), pick = (list, salt) => list[Math.floor(seed * salt) % list.length];
    const roofs = item.variant % styles.length === 1 ? TILE_PAINTS : THATCH_PAINTS;
    return { x, z, scale, floor, row: [x, floor, z, seed, scale, Math.cos(yaw), Math.sin(yaw), floor - low + INTO_GROUND, ...pick(WALL_PAINTS, 7919), 0, ...pick(roofs, 6131), 0] };
  }
  function rebuild() {
    for (const style of styles) style.houses.length = 0;
    for (const item of scatter.items.house) styles[item.variant % styles.length].houses.push(seat(item));
  }
  function queue(run, houses) {
    run.first = stream.reserve(houses.length);
    run.count = houses.length;
    houses.forEach(({ row }, k) => stream.data.set(row, (run.first + k) * stream.stride));
  }
  function select() {
    const { target, dist } = ctx.camera.pose, casters = clamp(dist * 0.78, 13, 150) * 1.5;
    stream.clear();
    for (const { houses, high, seen, casting } of styles) {
      queue(seen, houses.filter(({ x, z, floor, scale }) => pixelsPerMetre(ctx, x, floor + (high * scale) / 2, z, scale * 1.1 + 3)));
      queue(casting, houses.filter(({ x, z, scale }) => Math.hypot(x - target[0], z - target[2]) < casters + scale));
    }
    stream.upload();
  }

  terrain.onChange(({ height }) => (isStale ||= height));
  params.on((key) => (isStale ||= key === 'tide'));

  return {
    name: 'houses',
    update() {
      if (isStale || version !== scatter.version.house) rebuild();
      isStale = false;
      version = scatter.version.house;
      select();
    },
    drawShadow() {
      shadow.use();
      for (const { mesh, casting } of styles) stream.draw(mesh, casting.first, casting.count);
    },
    drawOpaque() {
      setState(gl);
      paint.use();
      for (const { mesh, seen } of styles) stream.draw(mesh, seen.first, seen.count);
    },
  };
}
