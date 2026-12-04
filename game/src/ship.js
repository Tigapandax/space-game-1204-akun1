// The lanternship and the rules of the run. The colony fleet is coming blind; you fly
// ahead of it, lighting one lantern at each discovery. Fuel-limited jumps between systems,
// scans that cost energy, docking that banks minerals and writes the discovery log. Light
// twelve lanterns before the tanks run dry, or strand and the fleet arrives in the dark.
// This module is pure logic (no DOM), so tests can fly the same rules.

import { CATALOG_TARGET, jumpCost } from './world-gen.js';

export const START_FUEL = 54; // the depot is dry: the lanternship launches on partial tanks
export const MAX_FUEL = 110;
export const START_ENERGY = 100;
export const MAX_ENERGY = 100;
export const SCAN_ENERGY = 12;
export const REFINE_MINERALS = 6; // minerals spent per refine
export const REFINE_FUEL = 8; // fuel gained per refine
export const ENERGY_PER_JUMP = 6; // reactors recharge a little on every jump

export const PHASE_PLAY = 'play';
export const PHASE_WIN = 'win';
export const PHASE_STRANDED = 'stranded';

export function newRun(sector) {
  return {
    sector,
    at: sector.homeId,
    fuel: START_FUEL,
    energy: START_ENERGY,
    minerals: 0,
    catalog: 0,
    jumps: 0,
    scans: 0,
    docks: 0,
    log: [
      {
        title: 'Lanternship away',
        body: `The fleet follows blind through ${sector.systems.length} systems of dark. Light ${CATALOG_TARGET} lanterns — one per discovery — before the tanks run dry.`,
        tag: 'info',
      },
    ],
    phase: PHASE_PLAY,
  };
}

export function currentSystem(run) {
  return run.sector.systems[run.at];
}

export function reachableSystems(run) {
  const from = currentSystem(run);
  return run.sector.systems
    .filter((s) => s.id !== run.at)
    .map((s) => ({ system: s, cost: jumpCost(from, s) }))
    .sort((a, b) => a.cost - b.cost);
}

function hasFuelSourceHere(run) {
  const here = currentSystem(run);
  if (here.sites.some((site) => !site.docked && site.fuelCache > 0)) return true;
  if (here.sites.some((site) => site.docked && site.kind === 'station') && run.minerals >= REFINE_MINERALS) return true;
  // An undocked station is a fuel source too: docking it banks minerals, and with what is
  // already in the hold that can be enough to refine — stranding a player in front of an
  // untouched station would be a lie.
  return here.sites.some(
    (site) => !site.docked && site.kind === 'station'
      && run.minerals + site.richness * 2 + (site.scanned ? 2 : 0) >= REFINE_MINERALS,
  );
}

export function checkStranded(run) {
  if (run.phase !== PHASE_PLAY) return false;
  const cheapest = reachableSystems(run)[0];
  if (cheapest && run.fuel >= cheapest.cost) return false;
  if (hasFuelSourceHere(run)) return false;
  run.phase = PHASE_STRANDED;
  run.log.push({
    title: 'Lanterns dark',
    body: `Tanks dry at ${currentSystem(run).name} with ${run.catalog}/${CATALOG_TARGET} lanterns lit. The beacon keeps blinking for a fleet that cannot see it.`,
    tag: 'info',
  });
  return true;
}

export function jumpTo(run, systemId) {
  if (run.phase !== PHASE_PLAY || systemId === run.at) return { ok: false, reason: 'no-jump' };
  const from = currentSystem(run);
  const to = run.sector.systems[systemId];
  const cost = jumpCost(from, to);
  if (run.fuel < cost) {
    checkStranded(run);
    return { ok: false, reason: 'fuel', cost };
  }
  run.fuel -= cost;
  run.energy = Math.min(MAX_ENERGY, run.energy + ENERGY_PER_JUMP);
  run.at = systemId;
  run.jumps += 1;
  const firstVisit = !to.visited;
  to.visited = true;
  if (firstVisit) {
    run.log.push({
      title: `Arrived: ${to.name}`,
      body: `${to.sites.length} site${to.sites.length === 1 ? '' : 's'} on local sensors. Scan before docking — fuel is the fleet's road.`,
      tag: 'info',
    });
  }
  checkStranded(run);
  return { ok: true, cost };
}

export function scanSite(run, site) {
  if (run.phase !== PHASE_PLAY || site.scanned) return { ok: false, reason: 'scanned' };
  if (run.energy < SCAN_ENERGY) return { ok: false, reason: 'energy' };
  run.energy -= SCAN_ENERGY;
  run.scans += 1;
  site.scanned = true;
  run.log.push({
    title: `Scan: ${site.name}`,
    body: `${site.kind === 'planet' ? 'Surface scan' : site.kind === 'station' ? 'Wreck scan' : 'Signal scan'} reads richness ${site.richness}/4${site.fuelCache > 0 ? `, fuel cache +${site.fuelCache}` : ''}. ${site.finding}.`,
    tag: 'scan',
  });
  return { ok: true };
}

export function dockSite(run, site) {
  if (run.phase !== PHASE_PLAY || site.docked) return { ok: false, reason: 'docked' };
  site.docked = true;
  run.docks += 1;
  const minerals = site.richness * 2 + (site.scanned ? 2 : 0);
  run.minerals += minerals;
  let fuelNote = '';
  if (site.fuelCache > 0) {
    run.fuel = Math.min(MAX_FUEL, run.fuel + site.fuelCache);
    fuelNote = ` Siphoned +${site.fuelCache} fuel.`;
  }
  run.catalog += 1;
  run.log.push({
    title: `Lantern ${run.catalog}/${CATALOG_TARGET} lit: ${site.name}`,
    body: `Logged ${site.finding}. Banked +${minerals} minerals.${fuelNote}`,
    tag: 'lantern',
  });
  if (run.catalog >= CATALOG_TARGET) {
    run.phase = PHASE_WIN;
    run.log.push({
      title: 'Twelve lanterns lit',
      body: `The last lantern catches with ${run.fuel} fuel to spare after ${run.jumps} jumps. Behind you, the fleet has its road home.`,
      tag: 'lantern',
    });
  } else {
    checkStranded(run);
  }
  return { ok: true, minerals };
}

export function canRefine(run) {
  const here = currentSystem(run);
  return (
    run.phase === PHASE_PLAY &&
    run.minerals >= REFINE_MINERALS &&
    here.sites.some((site) => site.docked && site.kind === 'station')
  );
}

export function refineFuel(run) {
  if (!canRefine(run)) return { ok: false, reason: 'refine' };
  run.minerals -= REFINE_MINERALS;
  run.fuel = Math.min(MAX_FUEL, run.fuel + REFINE_FUEL);
  run.log.push({
    title: 'Refined fuel',
    body: `Cracked ${REFINE_MINERALS} minerals into +${REFINE_FUEL} fuel at the station rig.`,
    tag: 'info',
  });
  return { ok: true };
}

export function lanternScore(run) {
  return run.catalog * 100 + run.minerals * 2 + run.fuel + (run.phase === PHASE_WIN ? 250 : 0);
}
