// Input and view state: mouse selection on the chart, panel buttons, keyboard shortcuts,
// the lanternship's drift animation between systems, and the scan/lantern effects that
// answer each action. Rules live in ship.js; this layer only turns gestures into rule
// calls and keeps the ship gliding.

import { MAP_W, jumpCost } from './world-gen.js';
import { jumpTo, scanSite, dockSite, refineFuel, currentSystem, checkStranded, PHASE_WIN, PHASE_STRANDED } from './ship.js';
import { sfxJump, sfxScan, sfxDock, sfxRefine, sfxDeny, sfxWin, sfxStranded, toggleMute, ensureAudio } from './audio.js';

export function newView(run) {
  const home = run.sector.systems[run.at];
  return {
    screen: 'title',
    selectedId: run.at,
    siteIndex: 0,
    shipX: home.x,
    shipY: home.y,
    transit: null,
    fx: null,
    time: 0,
    buttons: [],
  };
}

function afterAction(run, view) {
  checkStranded(run);
  if (run.phase === PHASE_WIN) {
    view.screen = 'win';
    sfxWin();
  } else if (run.phase === PHASE_STRANDED) {
    view.screen = 'stranded';
    sfxStranded();
  }
  const here = currentSystem(run);
  if (view.siteIndex >= here.sites.length) view.siteIndex = 0;
}

export function doJump(run, view) {
  if (view.transit || view.screen !== 'play') return;
  const from = currentSystem(run);
  const to = run.sector.systems[view.selectedId];
  if (!to || to.id === run.at) return;
  const result = jumpTo(run, to.id);
  if (!result.ok) {
    sfxDeny();
    afterAction(run, view);
    return;
  }
  sfxJump();
  view.siteIndex = 0;
  view.transit = {
    fromX: from.x,
    fromY: from.y,
    toX: to.x,
    toY: to.y,
    angle: Math.atan2(to.y - from.y, to.x - from.x),
    t: 0,
    duration: 0.9,
  };
  afterAction(run, view);
}

export function doScan(run, view) {
  if (view.transit || view.screen !== 'play') return;
  const site = currentSystem(run).sites[view.siteIndex];
  if (!site) return;
  const result = scanSite(run, site);
  if (result.ok) {
    sfxScan();
    view.fx = { kind: 'scan', systemId: run.at, siteIndex: view.siteIndex, t: 0 };
  } else sfxDeny();
  afterAction(run, view);
}

export function doDock(run, view) {
  if (view.transit || view.screen !== 'play') return;
  const site = currentSystem(run).sites[view.siteIndex];
  if (!site) return;
  const result = dockSite(run, site);
  if (result.ok) {
    sfxDock();
    view.fx = { kind: 'lantern', systemId: run.at, siteIndex: view.siteIndex, t: 0, catalog: run.catalog, name: site.name };
  } else sfxDeny();
  afterAction(run, view);
}

export function doRefine(run, view) {
  if (view.transit || view.screen !== 'play') return;
  const result = refineFuel(run);
  if (result.ok) sfxRefine();
  else sfxDeny();
  afterAction(run, view);
}

export function updateView(run, view, dt) {
  view.time += dt;
  if (view.fx) {
    view.fx.t += dt / 1.1;
    if (view.fx.t >= 1) view.fx = null;
  }
  if (view.transit) {
    view.transit.t += dt;
    const k = Math.min(1, view.transit.t / view.transit.duration);
    const ease = 1 - Math.pow(1 - k, 3); // fast launch, gentle drift-in
    view.shipX = view.transit.fromX + (view.transit.toX - view.transit.fromX) * ease;
    view.shipY = view.transit.fromY + (view.transit.toY - view.transit.fromY) * ease;
    if (k >= 1) view.transit = null;
  } else {
    const here = currentSystem(run);
    view.shipX = here.x + Math.sin(view.time * 0.7) * 6;
    view.shipY = here.y - 16 + Math.cos(view.time * 0.9) * 3;
  }
}

function pickSystem(run, mx, my) {
  let best = null;
  let bestDist = 34;
  for (const system of run.sector.systems) {
    const d = Math.hypot(system.x - mx, system.y - my);
    if (d < bestDist) {
      bestDist = d;
      best = system;
    }
  }
  return best;
}

export function handleClick(run, view, mx, my, controls) {
  ensureAudio();
  if (view.screen === 'title') {
    view.screen = 'play';
    return;
  }
  if (view.screen !== 'play') return;
  for (const b of view.buttons) {
    if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
      if (b.id.startsWith('site:')) {
        view.siteIndex = Number(b.id.slice(5));
      } else if (b.id === 'scan') doScan(run, view);
      else if (b.id === 'dock') doDock(run, view);
      else if (b.id === 'jump') doJump(run, view);
      else if (b.id === 'refine') doRefine(run, view);
      return;
    }
  }
  if (mx < MAP_W) {
    const system = pickSystem(run, mx, my);
    if (system) {
      if (system.id === view.selectedId && system.id !== run.at) doJump(run, view); // second click jumps
      else view.selectedId = system.id;
    }
  }
  void controls;
}

export function handleKey(run, view, key, controls) {
  ensureAudio();
  const k = key.toLowerCase();
  if (k === 'm') {
    toggleMute();
    return;
  }
  if (view.screen === 'title') {
    if (k === 'enter' || k === ' ') view.screen = 'play';
    return;
  }
  if (k === 'r') {
    controls.restart();
    return;
  }
  if (k === 'n') {
    controls.newSector();
    return;
  }
  if (view.screen !== 'play') return;
  if (k === 's') doScan(run, view);
  else if (k === 'd') doDock(run, view);
  else if (k === 'f') doRefine(run, view);
  else if (k === 'enter') doJump(run, view);
  else if (k === 'tab' || k === 'arrowdown' || k === 'arrowup') {
    const sites = currentSystem(run).sites;
    view.siteIndex = (view.siteIndex + (k === 'arrowup' ? sites.length - 1 : 1)) % sites.length;
  } else if (k === 'arrowright' || k === 'arrowleft') {
    const systems = run.sector.systems;
    view.selectedId = (view.selectedId + (k === 'arrowright' ? 1 : systems.length - 1)) % systems.length;
  }
}

export { jumpCost };
