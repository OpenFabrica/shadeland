// A page that starts again shows the same island from the same place: after a reload, and when the graphics driver took the
// picture away (a crash, an update, sleep). It then also leaves out the effect the driver died on.
const KEY = 'shadeland.rescue';
const PAUSE = 125e3; // browsers refuse WebGL to a page for about two minutes after the driver died under it
const LIMIT = 4; // crashes in a row

// Storage can be switched off in the browser, and what is found there may be anything.
function recall() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY)) ?? {};
    return { ...saved, at: +saved.at || 0, tries: +saved.tries || 0, skip: Array.isArray(saved.skip) ? saved.skip : [] };
  } catch {
    return { at: 0, tries: 0, skip: [] };
  }
}

/** Keeps `value` for the next start of the page; false when the browser does not allow it. */
function store(value) {
  // An island that is too large to keep is left out: at least the view survives.
  for (const kept of [value, { ...value, world: undefined }])
    try {
      sessionStorage.setItem(KEY, JSON.stringify(kept));
      return true;
    } catch {}
  return false;
}

const { at, tries, skip, pose, world, page } = recall();
const recent = Date.now() - at < PAUSE + 60e3;

/** `skip`: names of effects to leave out; `tries`: crashes in a row; `pose` and `world`: what to show again, if anything. */
export const rescue = { skip, tries: recent ? tries + 1 : 0, ...(recent || page === location.href ? { pose, world } : {}) };

// What has been taken over once must not come back over later work.
if (at || page) store({ at, tries, skip });

let crashed = false;
/** Keeps what `take()` returns, { pose, world } or nothing, for a reload of the page. */
export function guardReload(take) {
  addEventListener('pagehide', () => {
    const state = !crashed && take();
    if (state) store({ at, tries, skip, ...state, page: location.href });
  });
}

/** Says why there is no WebGL. After a crash it counts down to the moment the browser allows it again. */
export function withoutWebGL(veil) {
  const until = at + PAUSE;
  if (Date.now() > until) {
    veil.textContent = 'This island needs WebGL 2 with float render targets. Try a current desktop browser.';
    return;
  }
  store({ at, tries, skip, pose, world });
  const tick = () => {
    const s = Math.ceil((until - Date.now()) / 1000);
    if (s <= 0) return location.reload();
    veil.textContent = `The graphics driver was reset, and the browser holds 3D back for a moment. Repainting in ${s} s; restarting the browser is quicker.`;
    setTimeout(tick, 500);
  };
  tick();
}

/** Reloads the page when the context is lost. `take()` returns { pose, world, suspect } at that moment. */
export function guardContext(canvas, veil, take) {
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    veil.textContent = 'The graphics driver was reset. Repainting…';
    document.body.dataset.state = '';
    crashed = true;
    setTimeout(() => {
      const { suspect, ...state } = take();
      const counted = store({ at: Date.now(), tries: rescue.tries, skip: [...new Set([...skip, ...(suspect ? [suspect] : [])])], ...state });
      // Without a count of the crashes, reloading could go on for ever.
      if (counted && rescue.tries < LIMIT) location.reload();
      else veil.textContent = 'The graphics driver was reset. Close other heavy tabs or update the driver, then reload.';
    }, 1200);
  });
}
