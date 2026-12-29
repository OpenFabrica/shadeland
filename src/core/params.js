import { clamp } from './math.js';

// Every tunable the user can change. The panel builds its sliders from this table.
export const SCHEMA = {
  tide: { group: 'Water', value: 0, min: -1.2, max: 2, step: 0.01 },
  waveSize: { group: 'Water', value: 1, min: 0, max: 2.2, step: 0.01 },
  wavePeriod: { group: 'Water', value: 5.4, min: 3, max: 11, step: 0.1 },
  breakers: { group: 'Water', value: 1, min: 0, max: 2, step: 0.01 },
  foam: { group: 'Water', value: 1, min: 0, max: 2, step: 0.01 },
  caustics: { group: 'Water', value: 1, min: 0, max: 2, step: 0.01 },
  clarity: { group: 'Water', value: 1, min: 0.3, max: 2.5, step: 0.01 },
  sunAzimuth: { group: 'Light', value: 312, min: 0, max: 360, step: 1 },
  sunElevation: { group: 'Light', value: 54, min: -30, max: 88, step: 1 },
  clouds: { group: 'Weather', value: 1, min: 0, max: 2, step: 0.01 },
  wind: { group: 'Weather', value: 1, min: 0, max: 2.5, step: 0.01 },
  rain: { group: 'Weather', value: 0, min: 0, max: 1, step: 0.01 },
  snow: { group: 'Weather', value: 0, min: 0, max: 1, step: 0.01 },
  fog: { group: 'Weather', value: 0, min: 0, max: 1, step: 0.01 },
  ink: { group: 'Paint', value: 1, min: 0, max: 2, step: 0.01 },
  wash: { group: 'Paint', value: 1, min: 0, max: 2, step: 0.01 },
  grain: { group: 'Paint', value: 1, min: 0, max: 2, step: 0.01 },
  resolution: { group: 'Paint', value: 1, min: 0.5, max: 2, step: 0.05 },
  wild: { group: 'World', value: 0.5, min: 0, max: 1, step: 0.05 }, // how readily plants settle on newly made land
};

/** Plain numbers by key, plus `on(fn)` for change notifications. */
export function createParams(overrides = {}) {
  const values = Object.fromEntries(Object.entries(SCHEMA).map(([k, s]) => [k, s.value]));
  const listeners = new Set();
  const params = {
    ...values,
    set(key, value) {
      if (params[key] === value) return;
      params[key] = value;
      listeners.forEach((fn) => fn(key, value));
    },
    on(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  for (const [k, s] of Object.entries(SCHEMA)) {
    const v = parseFloat(overrides[k]);
    if (Number.isFinite(v)) params[k] = clamp(v, s.min, s.max);
  }
  return params;
}
