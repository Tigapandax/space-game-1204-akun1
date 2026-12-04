// Screenshot scenes behind ?shot=cover|arrive|discovery|end. Each scene plays the real
// rules forward with a small survey autopilot (nearest open site, scan when energy allows,
// refine when tanks run low), so every frame is a state the game itself produced.

import { jumpTo, scanSite, dockSite, refineFuel, canRefine, currentSystem, reachableSystems, PHASE_WIN } from './ship.js';
import { newView, updateView } from './ui.js';

function surveyStep(run) {
  const here = currentSystem(run);
  const open = here.sites.find((s) => !s.docked);
  if (open) {
    if (!open.scanned && run.energy >= 12) scanSite(run, open);
    dockSite(run, open);
    return true;
  }
  if (canRefine(run) && run.fuel < 40) {
    refineFuel(run);
    return true;
  }
  const target = reachableSystems(run).find(({ system }) => system.sites.some((s) => !s.docked));
  if (!target) return false;
  if (run.fuel < target.cost) {
    if (canRefine(run)) {
      refineFuel(run);
      return true;
    }
    const any = reachableSystems(run).find(({ cost }) => run.fuel >= cost);
    if (!any) return false;
    jumpTo(run, any.system.id);
    return true;
  }
  jumpTo(run, target.system.id);
  return true;
}

function playUntil(run, predicate, maxSteps = 400) {
  let steps = 0;
  while (run.phase === 'play' && !predicate(run) && steps < maxSteps) {
    if (!surveyStep(run)) break;
    steps += 1;
  }
}

export function stageShot(name, run) {
  const view = newView(run);
  view.screen = 'play';
  if (name === 'cover') {
    // A few discoveries in, mid-route to the next system: ship, chart, fuel and log all live.
    playUntil(run, (r) => r.catalog >= 3);
    const target = reachableSystems(run).find(({ system }) => system.sites.some((s) => !s.docked));
    if (target) {
      const from = currentSystem(run);
      view.selectedId = target.system.id;
      view.transit = {
        fromX: from.x,
        fromY: from.y,
        toX: target.system.x,
        toY: target.system.y,
        angle: Math.atan2(target.system.y - from.y, target.system.x - from.x),
        t: 0.45,
        duration: 0.9,
      };
      view.shipX = from.x + (target.system.x - from.x) * 0.55;
      view.shipY = from.y + (target.system.y - from.y) * 0.55;
    }
    view.siteIndex = 0;
    return view;
  }
  if (name === 'arrive') {
    // Fresh arrival at a system with sites still to work.
    playUntil(run, (r) => r.jumps >= 2 && currentSystem(r).sites.some((s) => !s.docked));
    const here = currentSystem(run);
    view.selectedId = here.id;
    const idx = here.sites.findIndex((s) => !s.docked);
    view.siteIndex = idx >= 0 ? idx : 0;
    updateView(run, view, 0.01);
    return view;
  }
  if (name === 'discovery') {
    // The moment a scan has just opened a rich site, log entry at the top.
    playUntil(run, (r) => r.catalog >= 5);
    const here = currentSystem(run);
    const idx = here.sites.findIndex((s) => s.docked);
    view.siteIndex = idx >= 0 ? idx : 0;
    view.selectedId = here.id;
    updateView(run, view, 0.01);
    return view;
  }
  // end: the completed catalog.
  playUntil(run, (r) => r.phase === PHASE_WIN);
  view.screen = run.phase === PHASE_WIN ? 'win' : 'play';
  view.selectedId = run.at;
  updateView(run, view, 0.01);
  return view;
}
