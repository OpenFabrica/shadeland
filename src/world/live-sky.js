import { sunPosition } from '../core/daylight.js';
import { clamp } from '../core/math.js';
import { SCHEMA } from '../core/params.js';
import { store } from '../core/store.js';

const FOLLOWING = 'shadeland.live-sky';
const SERVICE = 'https://api.open-meteo.com/v1/forecast';
const REFRESH = 15 * 60e3, RETRY = 60e3, PATIENCE = 10e3;
const COORDINATE_STEPS_PER_DEGREE = 10;
const TROPICS = 20;
const EASING = 1.2;
const DRY = { rain: 0, snow: 0, fog: 0 };
const WEATHER_BY_CODE = [
  { codes: [0, 1], name: 'clear' },
  { codes: [2], name: 'partlyCloudy' },
  { codes: [3], name: 'overcast' },
  { codes: [45, 48], name: 'fog', fog: 0.7 },
  { codes: [51, 53, 55, 56, 57], name: 'drizzle', rain: 0.25 },
  { codes: [61, 66, 80], name: 'rain', rain: 0.45 },
  { codes: [63, 81], name: 'rain', rain: 0.7 },
  { codes: [65, 67, 82], name: 'heavyRain', rain: 1 },
  { codes: [71, 77, 85], name: 'snow', snow: 0.4 },
  { codes: [73], name: 'snow', snow: 0.7 },
  { codes: [75, 86], name: 'snow', snow: 1 },
  { codes: [95, 96, 99], name: 'thunderstorm', rain: 1 },
];

async function fetchWeather({ latitude, longitude }) {
  const query = new URLSearchParams({ latitude, longitude, current: 'temperature_2m,weather_code,cloud_cover,wind_speed_10m' });
  const response = await fetch(`${SERVICE}?${query}`, { signal: AbortSignal.timeout(PATIENCE), referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error(`weather service answered ${response.status}`);
  const { temperature_2m: celsius, weather_code: code, cloud_cover: cover, wind_speed_10m: wind } = (await response.json()).current;
  const kind = WEATHER_BY_CODE.find(({ codes }) => codes.includes(code));
  if (!kind || ![celsius, cover, wind].every(Number.isFinite)) throw new Error('unknown weather report');
  const { codes, name, ...falling } = kind;
  return { name, celsius: Math.round(celsius), settings: { ...DRY, ...falling, clouds: cover / 50, wind: clamp(0.2 + wind / 16, 0, SCHEMA.wind.max) } };
}

export default async function create(ctx) {
  const { params } = ctx, listeners = new Set();
  const isSetByAddress = [...new URLSearchParams(location.search).keys()].some((key) => ['Light', 'Weather'].includes(SCHEMA[key]?.group));
  const guessedPlace = { latitude: TROPICS, longitude: -new Date().getTimezoneOffset() / 4 };
  const current = {};
  let state = { kind: 'off' }, place = guessedPlace, weather = {}, attempt = 0;

  function change(next) {
    state = next;
    listeners.forEach((listener) => listener());
  }
  async function refreshWeather() {
    const mine = ++attempt;
    try {
      const report = await fetchWeather(place);
      if (mine !== attempt) return;
      weather = report.settings;
      change({ kind: 'live', report, refreshAt: Date.now() + REFRESH });
    } catch {
      if (mine === attempt) change({ kind: 'noWeather', refreshAt: Date.now() + RETRY });
    }
  }
  function follow() {
    const mine = ++attempt;
    for (const key in SCHEMA) current[key] = params[key];
    change({ kind: 'locating' });
    if (!navigator.geolocation) return change({ kind: 'sunOnly' });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (mine !== attempt) return;
        const coarse = (degrees) => Math.round(degrees * COORDINATE_STEPS_PER_DEGREE) / COORDINATE_STEPS_PER_DEGREE;
        place = { latitude: coarse(coords.latitude), longitude: coarse(coords.longitude) };
        change({ kind: 'askingWeather' });
        refreshWeather();
      },
      () => mine === attempt && change({ kind: 'sunOnly' }),
      { maximumAge: 60 * 60e3, timeout: 20e3 },
    );
  }
  function stop() {
    attempt++;
    weather = {};
    place = guessedPlace;
    change({ kind: 'off' });
  }
  function observe() {
    const { azimuth, elevation } = sunPosition(Date.now(), place);
    return { ...weather, sunAzimuth: azimuth, sunElevation: clamp(elevation, SCHEMA.sunElevation.min, SCHEMA.sunElevation.max) };
  }
  function approach(key, goal, share) {
    const way = key === 'sunAzimuth' ? ((goal - current[key] + 540) % 360) - 180 : goal - current[key], fineness = SCHEMA[key].step / 10;
    current[key] = Math.abs(way) < fineness ? goal : current[key] + way * share;
    if (key === 'sunAzimuth') current[key] = (current[key] + 360) % 360;
    params.set(key, +(Math.round(current[key] / fineness) * fineness).toFixed(4));
  }

  ctx.liveSky = {
    state: () => state,
    onChange: (listener) => listeners.add(listener),
    toggle() {
      if (state.kind === 'off') follow();
      else stop();
      store.set(FOLLOWING, state.kind !== 'off');
    },
    release(key) {
      if (state.kind !== 'off' && key in observe()) this.toggle();
    },
  };
  if (!isSetByAddress && store.get(FOLLOWING, true)) follow();

  return {
    name: 'live-sky',
    update(dt) {
      if (state.kind === 'off' || ctx.isFrozen()) return;
      const goals = observe(), share = dt === 0 ? 1 : 1 - Math.exp(-dt * EASING);
      for (const key in goals) approach(key, goals[key], share);
      if (state.refreshAt < Date.now()) {
        state = { ...state, refreshAt: Infinity };
        refreshWeather();
      }
    },
  };
}
