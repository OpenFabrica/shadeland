import { clamp, lerp, mix3, rad, smoothstep, TAU } from './math.js';

const J2000 = 946728000000;
const DAY = 86400000;
const LOWEST_LIGHT = 12;
const MOON_LOW = 14, MOON_HIGH = 30;
const TWILIGHT_LIFT = 25;

export function sunPosition(time, { latitude, longitude }) {
  const days = (time - J2000) / DAY, anomaly = rad(357.529 + 0.98560028 * days);
  const ecliptic = rad(280.459 + 0.98564736 * days + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)), tilt = rad(23.439);
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(ecliptic), Math.cos(ecliptic)), declination = Math.asin(Math.sin(tilt) * Math.sin(ecliptic));
  const hourAngle = rad((18.697374558 + 24.06570982441908 * days) * 15 + longitude) - ascension, north = rad(latitude);
  const elevation = Math.asin(Math.sin(north) * Math.sin(declination) + Math.cos(north) * Math.cos(declination) * Math.cos(hourAngle));
  const azimuth = Math.atan2(-Math.sin(hourAngle), Math.tan(declination) * Math.cos(north) - Math.sin(north) * Math.cos(hourAngle));
  return { azimuth: ((azimuth / TAU) * 360 + 360) % 360, elevation: (elevation / TAU) * 360 };
}

function towards(azimuth, elevation) {
  const a = rad(azimuth), e = rad(elevation);
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
}

export function daylight({ sunAzimuth, sunElevation, clouds, rain, snow, fog }) {
  const night = smoothstep(1, -11, sunElevation), dusk = smoothstep(13, 2, sunElevation) * smoothstep(-10, -3, sunElevation);
  const gloom = Math.max(smoothstep(0, 0.4, rain) * 0.9, smoothstep(0, 0.4, snow) * 0.7, fog * 0.7, smoothstep(1.3, 2, clouds) * 0.6);
  const moonElevation = clamp(-sunElevation, MOON_LOW, MOON_HIGH), handover = smoothstep(-2, -9, sunElevation);
  const keyElevation = lerp(Math.max(sunElevation, LOWEST_LIGHT), moonElevation, handover) + TWILIGHT_LIFT * Math.sin(Math.PI * handover);

  const low = 1 - smoothstep(14, 46, sunElevation);
  let light = mix3([1.02, 1 - 0.09 * low, 0.965 - 0.27 * low], [1.05, 0.8, 0.6], dusk);
  light = mix3(mix3(light, [1, 1, 1], night), [0.95, 0.97, 0.99], gloom);
  let shade = mix3([0.7 - 0.06 * low, 0.72 - 0.08 * low, 0.88 - 0.04 * low], [0.6, 0.66, 0.82], night);
  shade = mix3(shade, light.map((v) => v * 0.9), gloom * 0.75);
  const sky = mix3(mix3([1, 1, 1], [1, 0.88, 0.84], dusk), [0.27, 0.38, 0.6], night), cover = mix3([1, 1, 1], [0.8, 0.85, 0.9], gloom);

  return {
    key: towards(sunAzimuth + 180 * handover, keyElevation),
    sun: towards(sunAzimuth, sunElevation),
    moon: towards(sunAzimuth + 180, moonElevation),
    night, dusk, gloom, light, shade,
    mood: [...sky.map((v, i) => v * cover[i]), 0.35 * Math.max(night, gloom)],
    clouds: Math.max(clouds, 1.6 * smoothstep(0, 0.3, Math.max(rain, snow))),
    caustics: (1 - 0.85 * night) * (1 - 0.8 * gloom),
  };
}
