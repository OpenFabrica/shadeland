import { setState } from '../core/gl.js';
import { hash2 } from '../core/math.js';

const MOST_DROPS = 5200, MOST_FLAKES = 2200;
const ROOM = [26, 18, 26];
const RAIN_CARRY = 2.6, SNOW_CARRY = 0.9;
const CLOCK_JUMP = 1e-3;
const SPLASHES_PER_SECOND = 9, SPLASH_VIEW = 45;

const VS = /* glsl */ `
#include <frame>
#include <noise>
uniform float uFlakes;
uniform vec2 uCarried;
out vec2 vAcross;
flat out float vStrength;
const vec3 ROOM = vec3(${ROOM.map((side) => side.toFixed(1))});
void main() {
  vec3 own = hash32(vec2(float(gl_InstanceID), 3.7 + uFlakes)), wind = vec3(uWind.x, 0., uWind.y) * uWind.z;
  float falling = mix(-11. - 3. * own.x, -1.1 - .7 * own.x, uFlakes);
  vec3 velocity = wind * mix(${RAIN_CARRY.toFixed(1)}, ${SNOW_CARRY.toFixed(1)}, uFlakes) + vec3(0., falling, 0.), travelled = vec3(uCarried.x, falling * uTime, uCarried.y);
  vec3 middle = uCamPos.xyz + uCamFwd.xyz * 10., drift = uFlakes * .25 * vec3(sin(uTime * 1.3 + own.x * TAU), 0., cos(uTime * 1.1 + own.y * TAU));
  vec3 at = middle + (fract((own * ROOM + travelled - middle) / ROOM) - .5) * ROOM + drift;
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  vec4 head = uViewProj * vec4(at, 1.), tail = uViewProj * vec4(at - velocity * .034, 1.);
  float away = head.w, pixel = uScreen.y / 882.;
  vec2 along = normalize((head.xy / max(head.w, .01) - tail.xy / max(tail.w, .01)) * uScreen.xy + 1e-4), across = vec2(-along.y, along.x);
  vec4 streak = corner.y > 0. ? head : tail;
  streak.xy += across * corner.x * max(.006 * uScreen.y / (uCamFwd.w * away), .7 * pixel) * uScreen.zw * 2. * streak.w;
  vec4 flake = head;
  flake.xy += corner * max((.012 + .014 * own.z) * uScreen.y / (uCamFwd.w * away), .9 * pixel) * uScreen.zw * 2. * head.w;
  gl_Position = mix(streak, flake, uFlakes);
  vAcross = corner;
  vStrength = smoothstep(1.2, 4., min(head.w, tail.w)) * smoothstep(20., 12., away) * step(uWave.x, at.y);
  if (vStrength <= 0.) gl_Position = vec4(2., 2., 2., 1.);
}`;

const FS = /* glsl */ `
#include <frame>
uniform float uFlakes;
in vec2 vAcross;
flat in float vStrength;
out vec4 o;
void main() {
  float streak = (1. - abs(vAcross.x)) * smoothstep(-1., .6, vAcross.y) * .62, flake = smoothstep(1., .55, length(vAcross)) * .92;
  float a = mix(streak, flake, uFlakes) * vStrength;
  o = vec4(mix(vec3(.90, .95, 1.), vec3(1.), uFlakes) * (1. + .5 * uSky.w) * a, a);
}`;

export default async function create(ctx) {
  const { gl, params, terrain } = ctx;
  const program = ctx.program('precipitation', VS, FS), corners = gl.createVertexArray();
  const carried = { rain: [0, 0], snow: [0, 0] };
  let lastTime = ctx.time;

  function carry(offset, share, dt) {
    const [x, z, strength] = ctx.frame.get('uWind');
    offset[0] = (offset[0] + x * strength * share * dt) % ROOM[0];
    offset[1] = (offset[1] + z * strength * share * dt) % ROOM[2];
  }
  function fall(uFlakes, uCarried, count) {
    program.use().set({ uFlakes, uCarried });
    gl.bindVertexArray(corners);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    gl.bindVertexArray(null);
  }
  return {
    name: 'precipitation',
    update(dt) {
      if (Math.abs(ctx.time - dt - lastTime) > CLOCK_JUMP) [carried.rain, carried.snow].forEach((offset) => offset.fill(0));
      lastTime = ctx.time;
      carry(carried.rain, RAIN_CARRY, dt);
      carry(carried.snow, SNOW_CARRY, dt);
      const { target, dist } = ctx.camera.pose, rate = params.rain * SPLASHES_PER_SECOND;
      if (dist > SPLASH_VIEW) return;
      for (let splash = Math.floor((ctx.time - dt) * rate) + 1; splash <= ctx.time * rate; splash++) {
        const x = target[0] + (hash2(splash, terrain.seed) - 0.5) * dist, z = target[2] + (hash2(splash, terrain.seed + 1) - 0.5) * dist;
        if (terrain.heightAt(x, z) < params.tide - 0.05) ctx.modules.ripples?.splash(x, z, 0.12, 0.012);
      }
    },
    drawOverlay() {
      const drops = Math.round(params.rain * MOST_DROPS), flakes = Math.round(params.snow * MOST_FLAKES);
      setState(gl, { write: false, blend: 'premul' });
      if (drops) fall(0, carried.rain, drops);
      if (flakes) fall(1, carried.snow, flakes);
    },
  };
}
