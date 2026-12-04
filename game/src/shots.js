// Screenshot scenes behind ?shot=cover|arrive|discovery|end. Each scene plays the real
// rules forward with the lanternship autopilot — a competent pilot that scans, docks,
// refines only what the next leg needs, and never jumps somewhere it cannot reach a fuel
// source from again — so every frame is a state the game itself produced.

import { jumpTo, scanSite, dockSite, refineFuel, canRefine, currentSystem, reachableSystems, PHASE_WIN } from './ship.js';
import { jumpCost } from './world-gen.js';
import { newView, updateView } from './ui.js';

function stationReachable(run, system, fuel) {
  // Fuel after docking everything here: caches siphoned along the way count.
  const afterDocks = fuel + system.sites.filter((s) => !s.docked).reduce((a, s) => a + s.fuelCache, 0);
  if (system.sites.some((s) => s.kind === 'station')) return true; // dock it, then refine
  return run.sector.systems.some(
    (s) => s.id !== system.id && jumpCost(system, s) <= afterDocks
      && (s.sites.some((t) => t.kind === 'station') || s.sites.some((t) => !t.docked && t.fuelCache > 0)),
  );
}

function surveyStep(run) {
  const here = currentSystem(run);
  const open = here.sites.find((s) => !s.docked);
  if (open) {
    if (!open.scanned && run.energy >= 12) scanSite(run, open);
    dockSite(run, open);
    return true;
  }
  const reach = reachableSystems(run);
  const withOpen = reach.filter(({ system }) => system.sites.some((s) => !s.docked));
  if (withOpen.length === 0) return false;
  const safe = withOpen.find(({ system, cost }) => run.fuel >= cost && stationReachable(run, system, run.fuel - cost));
  if (safe) {
    if (canRefine(run) && run.fuel < safe.cost + 10) { refineFuel(run); return true; }
    jumpTo(run, safe.system.id);
    return true;
  }
  if (canRefine(run)) { refineFuel(run); return true; }
  const stationHop = reach.find(({ system, cost }) => run.fuel >= cost && system.sites.some((s) => s.docked && s.kind === 'station'));
  if (stationHop) { jumpTo(run, stationHop.system.id); return true; }
  const anyHop = reach.find(({ cost }) => run.fuel >= cost);
  if (anyHop) { jumpTo(run, anyHop.system.id); return true; }
  return false;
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
    // A few lanterns in, mid-route to the next system: ship, chart, fuel and log all live.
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
    // Fresh arrival at a system with a planet and a stranger site still to work.
    playUntil(run, (r) => {
      if (r.jumps < 2) return false;
      const here = currentSystem(r);
      return here.sites.some((s) => !s.docked && s.kind === 'planet')
        && here.sites.some((s) => !s.docked && s.kind !== 'planet');
    });
    const here = currentSystem(run);
    view.selectedId = here.id;
    const idx = here.sites.findIndex((s) => !s.docked);
    view.siteIndex = idx >= 0 ? idx : 0;
    updateView(run, view, 0.01);
    return view;
  }
  if (name === 'discovery') {
    // The moment the fifth lantern catches: rings and sparkles mid-burst, banner up,
    // the new log entry at the top of the panel.
    playUntil(run, (r) => r.catalog >= 5);
    const here = currentSystem(run);
    const lit = [...run.log].reverse().find((e) => e.tag === 'lantern');
    const idx = lit ? here.sites.findIndex((s) => lit.title.endsWith(s.name)) : -1;
    const siteIndex = idx >= 0 ? idx : 0;
    view.siteIndex = siteIndex;
    view.selectedId = here.id;
    view.fx = { kind: 'lantern', systemId: run.at, siteIndex, t: 0.4, catalog: run.catalog, name: here.sites[siteIndex].name };
    updateView(run, view, 0.01);
    view.fx.t = 0.4; // updateView aged it; pin the frame mid-burst
    return view;
  }
  // end: all twelve lanterns lit.
  playUntil(run, (r) => r.phase === PHASE_WIN);
  view.screen = run.phase === PHASE_WIN ? 'win' : 'play';
  view.selectedId = run.at;
  updateView(run, view, 0.01);
  return view;
}
