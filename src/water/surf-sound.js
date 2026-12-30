import { clamp, rng, smoothstep } from '../core/math.js';
import { store } from '../core/store.js';
import { SIZE } from '../world/terrain.js';
import { CREST_PACE, WAVE_AGES, waveDrift, wavePhaseAt, waveStrengthOf } from './swash.js';

const MUTED = 'shadeland.muted';
const CELL = 4;
const GRID = SIZE / CELL;
const EAR_DISTANCE = 4;
const EAR_SEPARATION = 0.42;
const NOISE_SECONDS = 11;
const GLIDE = 0.04;
const HOLD = 0.4;
const FADE = 0.12;
const LAYERS = {
  roar: { from: 45, to: 480, gain: 2.2 },
  wash: { from: 380, to: 1500, gain: 0.75 },
  fizz: { from: 2800, to: 9000, gain: 0.15 },
};
const WASH_TREBLE = 4200;

function traceCoast(terrain, tide, isTraced) {
  const centre = (i) => (i + 0.5) * CELL - SIZE / 2, last = GRID - 1;
  const isWater = Array.from({ length: GRID * GRID }, (_, o) => terrain.heightAt(centre(o % GRID), centre(Math.floor(o / GRID))) < tide);
  const isReached = new Uint8Array(GRID * GRID), frontier = [], coast = [];
  const reach = (o) => {
    if (!isWater[o] || isReached[o]) return;
    isReached[o] = 1;
    frontier.push(o);
  };
  for (let i = 0; i < GRID; i++) for (const o of [i, last * GRID + i, i * GRID, i * GRID + last]) reach(o);
  while (frontier.length) {
    const o = frontier.pop(), i = o % GRID, j = Math.floor(o / GRID);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (i + di < 0 || i + di > last || j + dj < 0 || j + dj > last) continue;
      const next = o + di + dj * GRID;
      if (isWater[next]) {
        reach(next);
        continue;
      }
      const x = centre(i + di / 2), z = centre(j + dj / 2);
      coast.push({ x, z, drift: waveDrift(x, z, isTraced) });
    }
  }
  return coast;
}

function waveLoudness(phase, { wavePeriod, waveSize, breakers, foam }) {
  const index = Math.floor(phase), age = phase - index, { UP, HOLD: STALL, DOWN } = WAVE_AGES;
  const landed = waveStrengthOf(index), coming = waveStrengthOf(index + 1), height = waveSize * breakers;
  const visibleFrom = clamp(11.5 * coming * height, 3, 0.92 * wavePeriod * CREST_PACE) / CREST_PACE;
  const rising = coming * smoothstep(visibleFrom, 0.4, (1 - age) * wavePeriod), collapsing = landed * Math.exp((-age * wavePeriod) / 0.7);
  const climbing = age < UP ? smoothstep(0, 0.04, age) * (1 - age / UP) ** 1.2 : 0;
  const draining = age > STALL && age < DOWN ? Math.sin((Math.PI * (age - STALL)) / (DOWN - STALL)) : 0;
  return {
    roar: height * (rising + collapsing),
    wash: waveSize * landed * climbing,
    fizz: waveSize * foam * landed * (climbing + 0.6 * draining),
  };
}

function hearCoast(coast, { camera, params, beat }) {
  const { eye, right } = camera, power = { roar: [0, 0], wash: [0, 0], fizz: [0, 0] };
  for (const { x, z, drift } of coast) {
    const away = [x - eye[0], params.tide - eye[1], z - eye[2]], distance = Math.hypot(...away) || 1;
    const share = CELL / (distance * distance + EAR_DISTANCE * EAR_DISTANCE);
    const toRight = 0.5 + (EAR_SEPARATION * (away[0] * right[0] + away[1] * right[1] + away[2] * right[2])) / distance;
    const loudness = waveLoudness(wavePhaseAt(beat, drift), params);
    for (const layer in power) {
      const heard = share * loudness[layer] ** 2;
      power[layer][0] += heard * (1 - toRight);
      power[layer][1] += heard * toRight;
    }
  }
  return power;
}

function createMixer(audio, outputs) {
  const random = rng(5), noise = audio.createBuffer(2, NOISE_SECONDS * audio.sampleRate, audio.sampleRate);
  for (const channel of [0, 1]) noise.getChannelData(channel).forEach((_, i, samples) => (samples[i] = random() * 2 - 1));
  const source = new AudioBufferSourceNode(audio, { buffer: noise, loop: true });
  const channels = Object.fromEntries(Object.entries(LAYERS).map(([layer, { from, to }]) => {
    const low = new BiquadFilterNode(audio, { type: 'highpass', frequency: from, Q: 0 }), high = new BiquadFilterNode(audio, { type: 'lowpass', frequency: to, Q: 0 });
    const split = new ChannelSplitterNode(audio, { numberOfOutputs: 2 }), merge = new ChannelMergerNode(audio, { numberOfInputs: 2 });
    const ears = [0, 1].map((ear) => {
      const volume = new GainNode(audio, { gain: 0 });
      split.connect(volume, ear).connect(merge, 0, ear);
      return volume.gain;
    });
    source.connect(low).connect(high).connect(split);
    for (const output of outputs) merge.connect(output);
    return [layer, { ears, treble: high.frequency }];
  }));
  source.start();
  return channels;
}

function playSurf(channels, power, now) {
  const saturate = (heard) => Math.sqrt(heard) / (1 + Math.sqrt(heard));
  for (const layer in channels)
    channels[layer].ears.forEach((volume, ear) => {
      volume.cancelScheduledValues(now);
      volume.setTargetAtTime(saturate(power[layer][ear]) * LAYERS[layer].gain, now, GLIDE);
      volume.setTargetAtTime(0, now + HOLD, FADE);
    });
  channels.wash.treble.setTargetAtTime(LAYERS.wash.to + WASH_TREBLE * saturate(power.wash[0] + power.wash[1]), now, GLIDE);
}

export default async function create(ctx) {
  const { terrain, params } = ctx;
  let isMuted = store.get(MUTED, false), audio = null, channels = null, recordable = null, coast = [], isStale = true;

  function wake() {
    if (isMuted) return;
    audio ??= new AudioContext();
    recordable ??= new MediaStreamAudioDestinationNode(audio);
    channels ??= createMixer(audio, [audio.destination, recordable]);
    if (audio.state !== 'running') audio.resume();
  }
  for (const gesture of ['pointerdown', 'pointerup', 'keydown']) addEventListener(gesture, wake, true);
  terrain.onChange(({ height }) => (isStale ||= height));
  params.on((key) => (isStale ||= key === 'tide'));

  ctx.surfSound = {
    isMuted: () => isMuted,
    tracks: () => (isMuted || !recordable ? [] : recordable.stream.getAudioTracks()),
    toggle() {
      isMuted = !isMuted;
      store.set(MUTED, isMuted);
      wake();
    },
  };

  return {
    name: 'surf-sound',
    update() {
      if (!channels || isMuted) return;
      if (isStale) coast = traceCoast(terrain, params.tide, terrain.seed === 1);
      isStale = false;
      playSurf(channels, hearCoast(coast, ctx), audio.currentTime);
    },
  };
}
