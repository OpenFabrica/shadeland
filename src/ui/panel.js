import { chooseLanguage, language, LANGUAGE_NAMES, onLanguageChange, strings } from '../core/locale.js';
import { SCHEMA } from '../core/params.js';
import { clamp, hash2, noise2 } from '../core/math.js';
import { store } from '../core/store.js';
import { findVideoFormat, recordTab } from './record-video.js';
import { copyPost, copyText, writePost } from './share-to-x.js';

// Icons are pen lines over a loose colour wash that deliberately misses the outline a little.
const W = (d, fill) => `<path class="wash"${fill ? ` style="fill:${fill}"` : ''} d="${d}"/>`;
const L = (d) => `<path d="${d}"/>`;
const BLOT = 'M4.6 8.7C6.5 4.6 12.4 3.6 16.8 5c4 1.3 4.9 5.8 3.1 9.3-1.8 3.7-6.8 5.6-11 4.8C4.2 18.2 2.7 12.5 4.6 8.7z';
const ICONS = {
  look: W('M4 13.6C6.4 9 9.4 7.6 12.8 7.6s6.4 2 8.8 5.4c-2.6 4-5.6 5-8.8 5s-6.6-1.2-8.8-4.4z', '#a5cebb') + L('M2.6 12.3C5 8.2 8.3 6.2 12 6.2s7 2 9.4 6.1c-2.4 4-5.8 5.8-9.4 5.8s-7-1.9-9.4-5.8z') + L('M12.2 9.3c1.8.1 3 1.4 2.8 3.1-.1 1.6-1.4 2.7-3 2.6-1.7-.1-2.9-1.3-2.8-2.9.1-1.7 1.3-2.9 3-2.8z'),
  raise: W('M4 20c3-1 4.2-6.4 9-6.4 4.5 0 5.5 5.4 8.5 6.4z') + L('M2.5 19.3c3.7-.5 4.7-6.1 9.2-6.1 4.5 0 5.5 5.6 9.9 6') + L('M12 10.2V3.5M8.9 6.5l3.1-3.1 3.1 3.2'),
  lower: W('M3.5 12.8c3.5.4 4.8 7.2 9 7.2s5.6-6.8 9-7.2l-1.5 7.4H5z') + L('M2.5 12c3.7.3 4.9 7 9.4 7 4.5 0 5.8-6.8 9.7-7') + L('M12 3.3v7.3M8.9 7.7l3.1 3 3.1-3.1'),
  push: W('M3.5 20c4-.3 5-7.8 8.7-8.8 2.6-.6 3.4 2 2.3 4-.9 1.8.9 4.4 6.5 4.8z') + L('M2.5 19.2c4.1-.3 5-7.6 8.6-8.7 2.7-.8 3.7 1.9 2.5 4-1 1.9.8 4.3 8 4.6') + L('M13.6 5.6h7.2M17.7 2.6l3.2 3-3 3.2'),
  smooth: W('M3.5 18.5c3.4 0 4.2-5 7.4-5 3.4 0 4.6 4.4 10.6 5z') + L('M2.5 18c3.5 0 4.3-5.2 7.6-5.2S14.7 18 21.6 18') + L('M4.6 7.6c2-1.7 3.7-1.7 5.6 0 1.9 1.6 3.6 1.6 5.5 0 1.2-1 2.5-1.3 3.7-.8'),
  flatten: W('M4 20l3-7.2h12l2.8 7.2z') + L('M2.5 19.2l3.5-7.1h12.2l3.4 7.2') + L('M5 7.4c4.6-.3 9.4-.2 14.2 0'),
  cliff: W('M10 20.2l1-6.8-.6-3.2 1.2-5h10.2v15z') + L('M2.5 19.3h7.1l1-6.5-.8-3.1 1.2-5.1h10.6') + L('M14.6 8.3l-.7 3.7M18 10.8l-.5 4.6'),
  noise: W('M3.5 20.5l3-6.5 2.5 2.5 3-7 2.8 5.3 2-2.6 5 8.3z') + L('M2.5 18l3.1-5.5 2.2 2.7 3-7.6 2.6 5.5 2.1-2.9 2.3 5.7 1.6-2.2 2.2 4.3'),
  'paint-sand': W(BLOT, '#f1c98f') + L('M8 9.3h.01M12.2 7.8h.01M16.4 9.6h.01M9.8 12.6h.01M14 12.2h.01M7.6 15.3h.01M12 16h.01M16.2 14.9h.01'),
  'paint-grass': W(BLOT, '#a9c06a') + L('M8.8 16.2c0-2.7-.8-4.5-2-5.7M12 16.6c-.1-3.5.1-5.7.8-7.9M15 16.1c.2-2.1.9-3.7 2.3-4.9'),
  'paint-rock': W(BLOT, '#c9a98c') + L('M7.3 14.7l2.4-5.2 4.5-1 3 4.3-1.6 3.4-5.5.6zM9.7 9.5l2.1 3.3 5.3 0M11.8 12.8l-1.7 3.9'),
  'paint-auto': W(BLOT, '#f1c98f') + W('M12 4.3C16 4 20.6 5.6 20.7 10c0 4-3.4 7.6-7.4 9-2-4-2-10-1.3-14.7z', '#a9c06a') + L('M12 6.8c.5 3.1 1.8 4.5 4.9 4.9-3.1.5-4.4 1.8-4.9 4.9-.4-3.1-1.7-4.4-4.8-4.9 3.1-.4 4.4-1.8 4.8-4.9z'),
  rock: W('M4 18.6l2-6.3 5-4.5 6.3.8 4.5 5.5-.6 4.5z', '#d5b18d') + L('M2.8 17.7l2-6.2 5-4.6 6.3.8 4.8 5.6-.5 4.5zM9.8 6.9l2.1 5 5.3-.2 3.7 1.6M11.9 11.9l-2.2 5.8'),
  stack: W('M8.6 19l1.2-9 2.5-5.6 2.8 1.2 1.6 6 1.3 7.4z', '#d5b18d') + L('M7.3 18.2l1.3-8.7L11 3.4l2.9 1.2 1.7 6.2 1.3 7.3M11 3.4l.6 6.3-1.4 4.3M15.6 10.8l-2.3 1.7') + L('M2.8 20.2c1.6-1.1 3-1.1 4.6 0s3 1.1 4.6 0 3-1.1 4.6 0 3 1 4.4.1'),
  palm: W('M5 10c2-5 6-6 8.6-1.6 3-4.4 7-1 7.2 3.4-2-2-4-2.6-6.6-1.9C11 9 8 8 5 10z', '#a9c06a') + L('M10.6 20.8c-.3-4.3.5-7.7 2.1-11.1M12.7 9.7C10.5 7 7 7 4.3 9.6M12.7 9.7C11.3 6 8.8 4.2 6 4.5M12.7 9.7c.5-3.5 2.7-5.5 5.7-5.5M12.7 9.7c3-1.7 6-.6 7.7 2.3M12.7 9.7c2.2.8 3.5 2.7 3.5 5.4'),
  tree: W('M7.7 15.3c-3-.4-4-3.6-1.9-5.6C5.7 6.5 9 4.5 11.7 5.8c2.6-1.9 6.6-.4 6.8 2.6 2.7 1 2.8 5.4-.3 6.3-3 2-7 2-10.5.6z', '#a9c06a') + L('M6.8 14.3c-3-.3-4-3.6-1.9-5.7C4.8 5.4 8.2 3.4 11 4.8c2.6-2 6.7-.4 6.9 2.6 2.7 1.1 2.8 5.5-.3 6.4-1.4 1.6-3.7 1.6-5 .6-1.6 1.2-4.3 1.3-5.8-.1zM11 15.2l-.6 5.8M13.5 14.9l.5 6.1M8 10c.7-1 1.7-1.4 2.9-1.2'),
  bush: W('M4.7 18.6c-2-2-1-5.4 1.8-5.7.6-3.6 5-4.8 7.4-2.5 3-.9 5.7 1.2 5.3 3.8 2 1 2.2 3.3 1 4.6z', '#a9c06a') + L('M4 18.1c-2.1-1.9-1.2-5.5 1.7-5.9.5-3.6 5-4.9 7.5-2.5 3-1 5.8 1.2 5.3 3.9 2.1.9 2.4 3.3 1.2 4.6-5.2.5-10.4.4-15.7-.1zM8.2 14c.6-1 1.5-1.4 2.7-1.3M14.2 13.6c1-.2 1.7.1 2.3.8'),
  plant: W('M12 19C6 17 4 12 5 8c4 1 6 4 7.4 8C13 11 15 8 20 6.5c.5 6-2 10.5-8 12.5z', '#a9c06a') + L('M12 20.2C6.6 17.6 3.7 13 4.2 7.6c4.6 1.3 7.2 5.9 7.8 12.6zM12 20.2c-.2-6.9 2.4-11.9 8-13.9.6 6.5-2.3 11.3-8 13.9zM11.6 11.8c-.9-3 .1-6.2 2.4-8.4.9 1.5 1.3 3 1.2 4.7'),
  shell: W('M12.8 20C7.2 17.6 4.3 13.2 5.7 9.2 7.8 5.6 17.8 5.6 19.8 9.2c1.4 4-1.5 8.4-7 10.8z', '#eebfb4') + L('M12 19.2C6.3 16.8 3.4 12.4 4.9 8.3 7 4.7 17 4.7 19.1 8.3c1.5 4.1-1.5 8.5-7.1 10.9zM12 18.6V6M12 18.6L8.3 6.5M12 18.6l3.8-12.1M9.5 20.2h5.1'),
  house: W('M6.4 11.4l6.2-5.2 6.6 5.4.2 8.6H6.6z', '#f1c98f') + L('M3 12.2l8.9-7.9 9.2 7.8M5.3 10.6l.2 8.9 13.2-.1-.1-8.9M10.1 19.3l.1-5.4 3.8-.1.1 5.5'),
  erase: W('M5 16.4l8.6-9.6c.7-.7 1.5-.7 2.2-.1l4.6 4.3c.7.6.7 1.4.1 2.1L14 20H9z', '#eebfb4') + L('M3.9 15.4l8.8-9.7c.7-.7 1.5-.7 2.2-.1l4.7 4.4c.7.6.7 1.4.1 2.1L13 19.2H7.7zM9 9.8l6.9 6.3M13 19.2h7.7'),
  undo: L('M8.6 4.8L4 9.2l4.7 4.3M4.3 9.2c5.2-.4 9.2-.2 12 1.7 3.4 2.4 3 7.3-1 8.9'),
  redo: L('M15.4 4.8L20 9.2l-4.7 4.3M19.7 9.2c-5.2-.4-9.2-.2-12 1.7-3.4 2.4-3 7.3 1 8.9'),
  photo: W('M4.5 9h16v11h-16z', '#a5cebb') + L('M3.3 8.3l4.4-.2 1.5-2.7h5.7l1.6 2.7 4.2.2-.1 10.5-17.2.1zM12.1 10.3c2 0 3.3 1.4 3.3 3.2 0 1.8-1.4 3.1-3.3 3.1-2 0-3.3-1.3-3.3-3.1 0-1.9 1.4-3.2 3.3-3.2z'),
  video: W('M4 8.4h12.6v9.8H4z', '#a5cebb') + L('M3 7.3l12.4-.2.2 9.9-12.5.2zM15.6 10.6l5-2.8.1 8.7-5.1-2.7'),
  shareToX: L('M4.4 4.6l4.3-.2 11 15.1-4.4.2zM18.9 4.2c-2.1 2.3-4.2 4.5-6.2 6.9M10.7 13.2c-2 2.2-3.9 4.3-5.8 6.6'),
  dice: W('M6 7l13-1 1 13-13 1z', '#f1c98f') + L('M4.5 5.3l14.3-.8.8 14.3-14.3.8zM8.7 8.9h.01M15.3 8.5h.01M12 12.1h.01M9 15.5h.01M15.5 15.2h.01'),
  save: W('M6 6h14v14H6z', '#a5cebb') + L('M4.4 4.6l12-.1 3.2 3.3-.1 11.7-15 .1zM8 4.7l.1 4.5h6.7V4.6M7.8 19.4l.1-5.8h8.3v5.8'),
  download: L('M12 3.6v10.7M7.9 10.5l4.1 4 4.2-4.1M4.2 16.6l.3 3.3h15.2l.2-3.4'),
  open: W('M4 9h17l-2 10H5z', '#f1c98f') + L('M3.5 18.8L3.4 5.7l5.7-.1 1.7 2.3 7.5.1v2.7M3.5 18.8l3-8.2h15l-3 8.2z'),
  liveSky: W('M7.6 12.6c-.4-3 1.6-5 4.3-5 2.6 0 4.5 1.8 4.4 4.6-.1 2.6-2 4.4-4.4 4.4-2.5 0-4-1.6-4.3-4z', '#f1c98f') + L('M7.9 12.1c.1-2.5 1.9-4.2 4.2-4.1 2.4.1 4.1 1.8 4 4.2-.1 2.3-1.9 4-4.2 3.9-2.3-.1-4.1-1.7-4-4z') + L('M12 2.8v2.1M12.1 19.2v2.1M2.9 12.1H5M19.1 12h2.1M5.5 5.6l1.5 1.5M17 17l1.5 1.4M18.5 5.5L17 7M7 17l-1.5 1.5'),
  sound: W('M4 9.6l4.2-.3 4.6-4.4.4 14.6-4.9-4.2-4.4-.2z', '#a5cebb') + L('M3.2 9.3l4.5-.1 4.7-4.2-.1 14.3-4.7-4.4-4.3-.1z') + L('M15.4 9.3c1.3 1.6 1.3 3.8 0 5.5M18 6.9c2.6 3 2.6 7.3 0 10.4'),
  muted: W('M4 9.6l4.2-.3 4.6-4.4.4 14.6-4.9-4.2-4.4-.2z', '#a5cebb') + L('M3.2 9.3l4.5-.1 4.7-4.2-.1 14.3-4.7-4.4-4.3-.1z') + L('M15.6 9.6c1.6 1.6 3.2 3.2 5 4.9M20.5 9.5c-1.7 1.6-3.2 3.3-4.8 5'),
  hide: L('M3 11c2.5 3.2 5.5 4.8 9 4.8s6.5-1.6 9-4.8M6.2 14.2l-1.7 2.5M12 15.9v3M17.8 14.2l1.7 2.5'),
  reset: L('M5.2 5v4.7h4.7M5.5 9.5c1.5-3 4-4.6 7-4.4 4 .2 6.9 3.3 6.7 7.2-.2 4-3.3 6.8-7.2 6.7-3-.1-5.3-1.7-6.4-4.2'),
  chevron: L('M6.5 9.6c1.8 1.8 3.6 3.5 5.5 5.3 1.8-1.9 3.6-3.6 5.5-5.4'),
  close: L('M6.3 6.5c3.8 3.6 7.6 7.2 11.3 11.1M17.5 6.3C13.8 10 10.2 13.7 6.5 17.6'),
};
const TOOL_GROUPS = ['sculpt', 'paint', 'place'];
const VIEW_NAMES = ['hero', 'island', 'beach', 'cliffs', 'low', 'top'];
const SECONDS_PER_VIEW = 4, STEERED_SECONDS = 60;
const SLOTS = 'shadeland.saves', HELP = 'shadeland.help', OPEN = 'shadeland.panel';

const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

function localize(apply) {
  apply();
  onLanguageChange(apply);
}
function setProp(node, key, value) {
  if (key === 'html') node.innerHTML = value;
  else if (value === true) node.setAttribute(key, '');
  else if (value !== false && value != null) node.setAttribute(key, value);
}
function localizedText(read) {
  const node = new Text();
  localize(() => (node.data = read()));
  return node;
}
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (typeof v === 'function') localize(() => setProp(node, k, v()));
    else setProp(node, k, v);
  }
  node.append(...children.filter(Boolean).map((child) => (typeof child === 'function' ? localizedText(child) : child)));
  return node;
}

/** Rounded rectangle walked by an unsteady hand; `wobble` is the largest slip in px. */
function penPath(w, h, seed, inset, wobble, corner = 13) {
  const r = Math.min(corner, w / 2 - inset, h / 2 - inset);
  const x0 = inset, y0 = inset, x1 = w - inset, y1 = h - inset, pts = [];
  const slip = () => noise2(pts.length * 0.47, seed * 3.1, seed) * wobble * 1.6;
  const line = (ax, ay, bx, by) => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 26)), horizontal = ay === by;
    for (let i = 0; i < n; i++) {
      const t = i / n, s = slip();
      pts.push([ax + (bx - ax) * t + (horizontal ? 0 : s), ay + (by - ay) * t + (horizontal ? s : 0)]);
    }
  };
  const arc = (cx, cy, from) => {
    const k = r * (0.86 + 0.28 * hash2(pts.length, seed));
    for (const a of [0.12, 0.5, 0.88]) {
      const t = from + (a * Math.PI) / 2, s = r + (k - r) * 0.35;
      pts.push([cx + Math.cos(t) * s, cy + Math.sin(t) * s]);
    }
  };
  line(x0 + r, y0, x1 - r, y0); arc(x1 - r, y0 + r, -Math.PI / 2);
  line(x1, y0 + r, x1, y1 - r); arc(x1 - r, y1 - r, 0);
  line(x1 - r, y1, x0 + r, y1); arc(x0 + r, y1 - r, Math.PI / 2);
  line(x0, y1 - r, x0, y0 + r); arc(x0 + r, y0 + r, Math.PI);
  const mid = (a, b) => `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`;
  let d = `M${mid(pts[pts.length - 1], pts[0])}`;
  pts.forEach((p, i) => (d += `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${mid(p, pts[(i + 1) % pts.length])}`));
  return `${d}Z`;
}

let sheets = 0;
const redraw = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    const w = target.offsetWidth, h = target.offsetHeight, { svg, seed } = target.paper;
    if (!w || !h) continue;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const [sheet, tooth, first, second] = svg.children;
    const edge = penPath(w, h, seed, 2.5, 1.1);
    sheet.setAttribute('d', edge);
    tooth.setAttribute('d', edge);
    first.setAttribute('d', edge);
    second.setAttribute('d', penPath(w, h, seed + 40, 2.9, 1.7));
  }
});
/** Puts a sheet of watercolour paper with a pen border behind a box. The border is redrawn only when the box changes size. */
function paper(node) {
  node.insertAdjacentHTML('afterbegin', '<svg class="paper" aria-hidden="true"><path class="sheet"/><path class="tooth"/><path class="pen"/><path class="pen again"/></svg>');
  node.paper = { svg: node.firstChild, seed: ++sheets };
  redraw.observe(node);
  return node;
}

// Terrain compresses to a fraction of its size, which is what lets several islands fit into localStorage.
async function pack(data) {
  const stream = new Blob([JSON.stringify(data)]).stream().pipeThrough(new CompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}
function unpack(text) {
  const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
const fileName = (name) => name.trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'shadeland';

/**
 * Builds the interface inside `host`. `tools` is the editor's tool table; `options` holds the live option values and
 * `controls` describes their sliders; `actions` are the editor functions behind the buttons.
 */
export function createPanel(host, ctx, { tools, controls, options, actions }) {
  const { params } = ctx;
  let tool = null;

  // One tooltip serves every button; it is measured only when it opens.
  const tip = el('div', { class: 'tip', role: 'presentation' });
  function showTip(e) {
    const b = e.target.closest?.('[data-tip]');
    if (!b || (e.type === 'pointerover' && e.pointerType !== 'mouse') || (e.type === 'focusin' && !b.matches(':focus-visible'))) return;
    const keys = b.dataset.keys ? b.dataset.keys.split(' ').map((k) => `<kbd>${k}</kbd>`).join('') : '';
    tip.innerHTML = `<b>${b.dataset.tip}</b>${keys}${b.dataset.note ? `<span>${b.dataset.note}</span>` : ''}`;
    const r = b.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    const side = innerWidth > 720 && b.closest('.rail')?.getBoundingClientRect();
    const x = side ? side.right + 10 : clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8);
    const y = side ? r.top + r.height / 2 - h / 2 : r.top > innerHeight / 2 ? r.top - h - 10 : r.bottom + 10;
    tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    tip.classList.add('on');
  }
  const hideTip = () => tip.classList.remove('on');
  host.addEventListener('pointerover', showTip);
  host.addEventListener('focusin', showTip);
  for (const type of ['pointerout', 'focusout', 'pointerdown']) host.addEventListener(type, hideTip);

  const button = (name, label, onclick, { keys, note, pressed, cls = 'tool', text } = {}) =>
    el('button', { type: 'button', class: cls, 'aria-label': label, 'aria-pressed': pressed, 'data-tip': label, 'data-keys': keys, 'data-note': note, onclick, html: icon(name) }, text && el('span', {}, text));

  // Tool rail
  const toolButtons = {};
  const toolButton = (id) => {
    const { key } = tools[id], row = Object.keys(tools).filter((other) => tools[other].key === key), nextId = row[(row.indexOf(id) + 1) % row.length];
    const label = () => strings.tools[id].label;
    const note = () => (nextId === id ? strings.tools[id].does : strings.nextToolOnKey(strings.tools[id].does, key, strings.tools[nextId].label));
    toolButtons[id] = button(id, label, () => actions.pick(id), { keys: key, note, pressed: 'false', cls: `tool ${id === 'look' ? 'wide' : 'named'}`, text: label });
    return toolButtons[id];
  };
  const rail = paper(el('div', { class: 'rail', role: 'toolbar', 'aria-label': () => strings.panel.tools },
    el('div', { class: 'rail-tools' },
      el('div', { class: 'group' }, toolButton('look')),
      ...TOOL_GROUPS.map((group) =>
        el('div', { class: 'group', role: 'group', 'aria-label': () => strings.toolGroups[group] }, el('h2', {}, () => strings.toolGroups[group]), ...Object.keys(tools).filter((id) => tools[id].group === group).map(toolButton))),
    ),
  ));

  /** Labelled slider. `format` turns the value into the text beside it. */
  function slider({ label, min, max, step, format, value, reset, oninput, hint }) {
    const out = el('output', {});
    const input = el('input', {
      type: 'range', min, max, step, 'aria-label': label, title: hint,
      oninput: () => { oninput(+input.value); show(+input.value); },
      ondblclick: () => reset != null && commit(reset),
      onkeydown: (e) => { if (reset != null && (e.key === 'Backspace' || e.key === 'Delete')) commit(reset); },
    });
    const show = (v) => {
      const text = format(v);
      if (input.valueAsNumber !== v) input.value = v;
      input.style.setProperty('--fill', `${(((v - min) / (max - min)) * 100).toFixed(1)}%`);
      if (out.textContent !== text) out.textContent = text;
      input.setAttribute('aria-valuetext', text);
    };
    const commit = (v) => { oninput(v); show(v); };
    show(value);
    return { node: el('label', { class: 'slider' }, el('span', {}, label), input, out), show };
  }

  // Options strip: every control exists once and is shown when the active tool uses it.
  const optionSliders = Object.fromEntries(Object.entries(controls).map(([key, c]) => [key, slider({ ...c, label: () => strings.options[key], value: options[key], oninput: (v) => (options[key] = v) })]));
  const stripName = el('strong', {}), stripDoes = el('span', { class: 'hint' }), stripShift = el('span', { class: 'hint shift' });
  const strip = paper(el('div', { class: 'strip', role: 'group', 'aria-label': () => strings.panel.toolOptions },
    el('div', { class: 'about' }, stripName, stripDoes, stripShift), ...Object.values(optionSliders).map((s) => s.node)));

  // Right panel
  const undo = button('undo', () => strings.panel.undo, actions.undo, { keys: `${actions.mod} Z` });
  const redo = button('redo', () => strings.panel.redo, actions.redo, { keys: `⇧ ${actions.mod} Z` });
  const body = el('div', { class: 'panel-body', id: 'panel-body' });
  const fold = el('button', { type: 'button', class: 'tool fold', 'aria-controls': 'panel-body', html: icon('chevron'), onclick: () => { setOpen(!panel.classList.contains('open')); store.set(OPEN, panel.classList.contains('open')); } });
  const sound = button('sound', '', actions.toggleSound, { keys: 'M' });
  function showSound() {
    const isMuted = ctx.surfSound.isMuted(), label = isMuted ? strings.panel.playSound : strings.panel.muteSound;
    sound.innerHTML = icon(isMuted ? 'muted' : 'sound');
    sound.setAttribute('aria-label', label);
    sound.dataset.tip = label;
  }
  localize(showSound);
  const panel = paper(el('section', { class: 'panel', 'aria-label': () => strings.panel.studio },
    el('header', {}, el('h1', {}, 'Shadeland'), undo, redo, sound, button('hide', () => strings.panel.hideAll, actions.toggleUi, { keys: 'H' }), fold), body));
  function describeFold() {
    const open = panel.classList.contains('open');
    fold.setAttribute('aria-label', open ? strings.panel.closePanel : strings.panel.openPanel);
    fold.dataset.tip = open ? strings.panel.closePanelTip : strings.panel.openPanelTip;
  }
  onLanguageChange(describeFold);
  function setOpen(open) {
    panel.classList.toggle('open', open);
    body.inert = !open;
    fold.setAttribute('aria-expanded', open);
    describeFold();
  }

  const sliders = {};
  const slidersOf = (group) => Object.entries(SCHEMA).filter(([, s]) => s.group === group).map(([key, s]) => {
    const digits = s.step >= 1 ? 0 : s.step >= 0.1 ? 1 : 2;
    sliders[key] = slider({ ...s, label: () => strings.params[key], value: params[key], reset: s.value, hint: () => strings.panel.doubleClickResets, format: (v) => v.toFixed(digits), oninput: (v) => { ctx.liveSky.release(key); params.set(key, v); } });
    return sliders[key].node;
  });
  // The World sliders sit with the island actions; every other group folds.
  const groups = [...new Set(Object.values(SCHEMA).map((s) => s.group))].filter((group) => group !== 'World').map((group) =>
    el('details', { name: 'studio' }, el('summary', { html: () => `<span>${strings.paramGroups[group]}</span>${icon('chevron')}` }), ...slidersOf(group)));
  params.on((key, value) => sliders[key]?.show(value));
  function resetSliders() {
    const before = Object.keys(SCHEMA).map((key) => [key, params[key]]);
    for (const key in SCHEMA) params.set(key, SCHEMA[key].value);
    toast(strings.toast.slidersReset, () => before.forEach(([key, value]) => params.set(key, value)));
  }

  const chip = (label, onclick, name, note) => el('button', { type: 'button', class: 'chip', 'data-tip': note, onclick, html: name ? icon(name) : '' }, el('span', {}, label));
  const seed = el('input', {
    type: 'number', min: 1, max: 999999, step: 1, value: ctx.terrain.seed, 'aria-label': () => strings.panel.seedLabel,
    onfocus: () => requestAnimationFrame(() => seed.select()),
    onblur: () => {
      if (+seed.value === ctx.terrain.seed) return;
      if (+seed.value) grow(clamp(Math.round(+seed.value), 1, 999999));
      else seed.value = ctx.terrain.seed;
    },
    onkeydown: (e) => {
      if (e.key === 'Escape') seed.value = ctx.terrain.seed;
      if (e.key !== 'Enter') return;
      if (+seed.value === ctx.terrain.seed) grow(ctx.terrain.seed);
      seed.blur();
    },
  });
  const saveName = el('input', { type: 'text', maxlength: 32, 'aria-label': () => strings.panel.saveNameLabel, onkeydown: (e) => e.key === 'Enter' && save() });
  const saves = el('ul', { class: 'saves', 'aria-label': () => strings.panel.savedIslands });
  const post = () => writePost({ text: strings.share.text, seed: ctx.terrain.seed, wild: params.wild });
  async function sharePicture() {
    try {
      await copyPost(post(), actions.picture);
      toast(strings.share.copied);
    } catch {
      toast(strings.share.notCopied);
    }
  }
  const viewChips = Object.fromEntries(VIEW_NAMES.map((view) => [view, chip(() => strings.views[view], () => actions.view(view))]));
  let filming = { kind: 'idle' };
  const isFilming = () => filming.kind === 'touring' || filming.kind === 'steered';
  const viewOnTour = () => filming.kind === 'touring' && VIEW_NAMES[VIEW_NAMES.length - Math.ceil(filming.secondsLeft / SECONDS_PER_VIEW)];
  const describeFilming = () => (isFilming() ? strings.share.stopVideo(filming.secondsLeft) : strings.panel.shareVideo);
  function setFilming(next) {
    const lastView = viewOnTour();
    filming = next;
    const view = viewOnTour();
    if (view && view !== lastView) actions.view(view);
    for (const name of VIEW_NAMES) viewChips[name].setAttribute('aria-pressed', name === view);
    videoChip.querySelector('span').textContent = describeFilming();
    videoChip.setAttribute('aria-pressed', isFilming());
  }
  function countDown() {
    if (filming.secondsLeft > 1) setFilming({ ...filming, secondsLeft: filming.secondsLeft - 1 });
    else filming.stop();
  }
  function takeOver({ target }) {
    if (filming.kind === 'touring' && !videoChip.contains(target)) setFilming({ ...filming, kind: 'steered', secondsLeft: STEERED_SECONDS });
  }
  for (const input of ['pointerdown', 'wheel', 'keydown']) addEventListener(input, takeOver, { capture: true, passive: true });
  async function shareVideo() {
    if (isFilming()) return filming.stop();
    if (filming.kind === 'choosing') return;
    const format = findVideoFormat();
    if (!format) return toast(strings.share.noVideo);
    setFilming({ kind: 'choosing' });
    let clock = 0;
    try {
      const isTextCopied = await copyText(post());
      const { stop, finished } = await recordTab({ format, soundTracks: ctx.surfSound.tracks() });
      setFilming({ kind: 'touring', secondsLeft: VIEW_NAMES.length * SECONDS_PER_VIEW, stop });
      clock = setInterval(countDown, 1000);
      download(await finished, `${fileName(saveName.value)}.mp4`);
      toast(isTextCopied ? strings.share.videoSaved : strings.share.videoSavedWithoutText);
    } catch (error) {
      toast(error?.name === 'NotAllowedError' ? strings.share.videoRefused : strings.share.videoFailed);
    } finally {
      clearInterval(clock);
      setFilming({ kind: 'idle' });
    }
  }
  const videoChip = chip(describeFilming, shareVideo, 'video', () => strings.panel.shareVideoNote);
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: () => { const f = file.files[0]; file.value = ''; if (f) open(async () => JSON.parse(await f.text()), strings.toast.opened(f.name)); } });

  /** Growing blocks the page for a moment, so the message has to reach the screen first. */
  function grow(value) {
    toast(strings.toast.growing);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      actions.regenerate(value);
      suggestName();
      toast(strings.toast.islandReady(value), actions.undo);
    }));
  }
  async function open(read, done) {
    try {
      actions.load(await read());
      toast(done, actions.undo);
    } catch {
      toast(strings.toast.cannotOpen);
    }
  }

  // Saved islands by name. Every change reads the stored list again, because compressing takes a while and other tabs save too.
  const slots = () => new Map(Object.entries(store.get(SLOTS, {})));
  /** Writes one saved island, or removes it when `text` is empty. False when the browser has no room. */
  function putSlot(name, text) {
    const all = slots();
    if (text) all.set(name, text);
    else all.delete(name);
    const done = store.set(SLOTS, Object.fromEntries(all));
    if (done) listSaves();
    else toast(strings.toast.storageFull);
    return done;
  }
  let suggestedName = '';
  /** Suggests a name that no saved island has yet, so that saving a new one never replaces an old one. */
  function suggestName() {
    const taken = slots(), base = strings.panel.defaultIslandName;
    suggestedName = base;
    for (let n = 2; taken.has(suggestedName); n++) suggestedName = `${base} ${n}`;
    saveName.value = suggestedName;
  }
  suggestName();
  // Saving and deleting run one after the other, in the order the user asked for them.
  let pending = Promise.resolve();
  const inOrder = (job) => (pending = pending.then(job).catch(() => toast(strings.toast.saveFailed)));
  function save() {
    const name = saveName.value.trim() || strings.panel.defaultIslandName, world = actions.save();
    inOrder(async () => {
      const text = await pack(world), before = slots().get(name);
      if (!putSlot(name, text)) return;
      if (before) toast(strings.toast.replaced(name), () => inOrder(() => putSlot(name, before)));
      else toast(strings.toast.saved(name));
    });
  }
  const discard = (name) => inOrder(() => {
    const before = slots().get(name);
    if (before && putSlot(name)) toast(strings.toast.deleted(name), () => inOrder(() => putSlot(name, before)));
  });
  function listSaves() {
    saves.replaceChildren(...[...slots()].map(([name, text]) => {
      const pick = el('button', { type: 'button', class: 'chip', 'aria-label': strings.panel.loadIsland(name), onclick: () => { saveName.value = name; open(() => unpack(text), strings.toast.loaded(name)); } }, name);
      const drop = button('close', strings.panel.deleteIsland(name), () => { hideTip(); discard(name); }, { cls: 'tool small' });
      return el('li', {}, pick, drop);
    }));
  }
  localize(listSaves);
  onLanguageChange(() => {
    if (saveName.value === suggestedName && !slots().has(suggestedName)) suggestName();
  });

  const followSky = chip(() => strings.panel.followSky, () => ctx.liveSky.toggle(), 'liveSky', () => strings.panel.followSkyNote);
  const skyReport = el('span', { class: 'hint', role: 'status' });
  const weatherSource = el('a', { class: 'hint', href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener' }, 'Open-Meteo');
  function describeSky() {
    const state = ctx.liveSky.state();
    followSky.setAttribute('aria-pressed', state.kind !== 'off');
    skyReport.textContent = state.kind === 'live' ? strings.liveSky.live(strings.weather[state.report.name], state.report.celsius) : strings.liveSky[state.kind];
    weatherSource.hidden = state.kind !== 'live';
  }
  localize(describeSky);
  ctx.liveSky.onChange(describeSky);

  const languageChips = Object.entries(LANGUAGE_NAMES).map(([code, name]) =>
    el('button', { type: 'button', class: 'chip', lang: code, 'aria-pressed': () => String(code === language), onclick: () => chooseLanguage(code) }, name));

  body.append(
    el('div', { class: 'views', role: 'group', 'aria-label': () => strings.panel.viewsGroup }, ...Object.values(viewChips)),
    el('div', { class: 'live-sky' }, followSky, skyReport, weatherSource),
    ...groups,
    el('div', { class: 'row reset' }, chip(() => strings.panel.resetSliders, resetSliders, 'reset')),
    el('div', { class: 'world', role: 'group', 'aria-label': () => strings.panel.islandGroup },
      el('div', { class: 'row' }, chip(() => strings.panel.newIsland, () => grow(1 + Math.floor(Math.random() * 999999)), 'dice'), chip(() => strings.panel.restart, () => grow(ctx.terrain.seed), 'reset', () => strings.panel.restartNote)),
      el('label', { class: 'field' }, el('span', {}, () => strings.panel.seed), seed),
      ...slidersOf('World'),
      el('div', { class: 'row' }, saveName, chip(() => strings.panel.save, save, 'save')),
      saves,
      el('div', { class: 'row' }, chip(() => strings.panel.download, () => download(new Blob([JSON.stringify(actions.save())], { type: 'application/json' }), `${fileName(saveName.value)}.json`), 'download'), chip(() => strings.panel.openFile, () => file.click(), 'open'), file),
      el('div', { class: 'row' }, chip(() => strings.panel.savePicture, () => actions.picture((canvas) => canvas.toBlob((blob) => { download(blob, `${fileName(saveName.value)}.png`); toast(strings.toast.pictureSaved); }, 'image/png')), 'photo')),
      el('div', { class: 'row' }, chip(() => strings.panel.sharePicture, sharePicture, 'shareToX', () => strings.panel.sharePictureNote), videoChip),
    ),
    el('div', { class: 'row languages', role: 'group', 'aria-label': () => strings.panel.languageGroup }, ...languageChips),
  );

  const message = el('div', { class: 'toast', role: 'status' });
  let messageTimer = 0, takeBack = null;
  function hideToast() {
    message.classList.remove('on');
    message.inert = true;
  }
  /** Short message; with `undo` it stays longer and offers a button that takes the step back. */
  function toast(text, undo = null) {
    takeBack = undo;
    message.replaceChildren(el('span', {}, text), ...(undo ? [el('button', { type: 'button', onclick: () => { hideToast(); undo(); } }, strings.panel.undo)] : []));
    message.classList.add('on');
    message.inert = false;
    clearTimeout(messageTimer);
    messageTimer = setTimeout(hideToast, undo ? 6000 : 3200);
  }

  const readout = el('div', { class: 'readout', 'aria-hidden': 'true' });
  const peek = el('button', { type: 'button', class: 'peek', 'aria-label': () => strings.panel.showInterface, html: icon('look'), onclick: actions.toggleUi });
  host.append(rail, panel, strip, readout, tip, message, peek);
  setOpen(innerWidth > 720 && store.get(OPEN, innerWidth >= 1000));

  // While the interface is hidden, any movement of the pointer shows the way back for two seconds.
  let peekTimer = 0;
  function showPeek() {
    if (!host.classList.contains('bare')) return;
    peek.classList.add('on');
    clearTimeout(peekTimer);
    peekTimer = setTimeout(() => peek.classList.remove('on'), 2000);
  }
  addEventListener('pointermove', showPeek);

  function showHistory() {
    undo.disabled = !ctx.world.canUndo();
    redo.disabled = !ctx.world.canRedo();
    if (document.activeElement !== seed) seed.value = ctx.terrain.seed;
    if (takeBack === actions.undo) hideToast(); // it would now take back a later step
  }
  ctx.world.onChange(showHistory);
  showHistory();

  if (!store.get(HELP, false)) {
    const touch = matchMedia('(pointer: coarse)').matches;
    const help = paper(el('p', { class: 'help' },
      el('span', {},
        () => (touch ? strings.help.moveByTouch : strings.help.moveByMouse), el('br'),
        () => (touch ? strings.help.closeUpByTouch : strings.help.closeUpByMouse)),
      button('close', () => strings.help.dismiss, () => { store.set(HELP, true); hideTip(); help.remove(); }, { cls: 'tool small' })));
    host.append(help);
  }

  // A mouse click must not leave focus behind, or Space and the arrow keys would work the button instead of the camera.
  host.addEventListener('pointerup', (e) => {
    const b = e.target.closest('button, input[type=range], summary');
    if (b) requestAnimationFrame(() => b.blur());
  });

  function describeTool() {
    const { label, does, shift = '' } = strings.tools[tool];
    stripName.textContent = label;
    stripDoes.textContent = does;
    stripShift.textContent = shift;
  }
  onLanguageChange(describeTool);

  let shown = '';
  return {
    setTool(id) {
      if (tool) toolButtons[tool].setAttribute('aria-pressed', 'false');
      tool = id;
      const t = tools[id];
      toolButtons[id].setAttribute('aria-pressed', 'true');
      toolButtons[id].scrollIntoView({ block: 'nearest', inline: 'nearest' });
      for (const key in optionSliders) optionSliders[key].node.hidden = !t.options?.includes(key);
      describeTool();
      strip.classList.toggle('on', !!t.options);
    },
    showSound,
    showOption: (key) => optionSliders[key].show(options[key]),
    setHidden(hidden) {
      host.classList.toggle('bare', hidden);
      for (const part of [rail, panel, strip]) part.inert = hidden;
      hideToast();
      if (hidden) toast(matchMedia('(pointer: coarse)').matches ? strings.toast.bringBackByTouch : strings.toast.bringBackByMouse);
      showPeek();
    },
    /** Small label beside a mouse pointer or above a finger; an empty text hides it. */
    setReadout(text, { x, y, touch } = {}) {
      if (text !== shown) {
        readout.classList.toggle('on', !!text);
        if (text) readout.textContent = text;
        shown = text;
      }
      if (text) readout.style.transform = `translate(clamp(8px, ${touch ? `${x}px - 50%` : `${x + 24}px`}, 100vw - 100% - 8px), clamp(8px, ${touch ? y - 84 : y + 20}px, 100vh - 100% - 8px))`;
    },
  };
}
