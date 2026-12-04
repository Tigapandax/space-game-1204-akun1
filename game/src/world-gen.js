// Sector generation: 14 star systems scattered over the survey chart, each holding 1-3
// visitable sites (a planet, a wrecked station, or an anomaly). Everything is derived from
// one seed, so the same sector is rebuilt identically on every load.

import { makeRng, pick, randInt, shuffle } from './rng.js';

export const MAP_W = 880;
export const MAP_H = 480;
export const SYSTEM_COUNT = 14;
export const CATALOG_TARGET = 12;

const NAME_A = ['Vel', 'Kor', 'Thren', 'Ossa', 'Mir', 'Tal', 'Ish', 'Dun', 'Aurel', 'Cind', 'Halv', 'Nor', 'Pell', 'Sov'];
const NAME_B = ['ara', 'is', 'une', 'or', 'eth', 'ia', 'ov', 'ek', 'an', 'ys'];
const STAR_COLORS = ['#ffd98a', '#ffb27a', '#fff3c4', '#a8c8ff', '#ffc4d6', '#c9f2d8'];

export const SITE_KINDS = {
  planet: { label: 'Planet', color: '#7ad0ff' },
  station: { label: 'Wrecked station', color: '#ffb27a' },
  anomaly: { label: 'Anomaly', color: '#d69aff' },
};

const PLANET_FINDINGS = [
  'glass dunes ringing under a thin sky',
  'a salt sea that never quite freezes',
  'basalt spires older than the chart',
  'slow rivers of dark, sweet water',
  'caves breathing warm mineral air',
  'a forest of pale, chiming reeds',
  'tide pools full of silver fry',
  'red dust plains stitched with old tracks',
];

const STATION_FINDINGS = [
  'a crew log ending mid-sentence, dated 40 years ago',
  'greenhouses still cycling on stored light',
  'a docking arm frozen around an empty berth',
  'sleeping pods, all open, all empty',
  'a beacon repeating one word: HOME',
  'cargo of seed vaults, seals unbroken',
];

const ANOMALY_FINDINGS = [
  'a signal that answers before it is sent',
  'light bending around nothing visible',
  'a cold spot where clocks run slow',
  'echoes of a jump no ship has made',
  'a ring of dust orbiting an absent mass',
  'radio static shaped almost like music',
];

function findingsFor(kind) {
  if (kind === 'planet') return PLANET_FINDINGS;
  if (kind === 'station') return STATION_FINDINGS;
  return ANOMALY_FINDINGS;
}

function makeSite(rng, systemName, index) {
  const kind = pick(rng, ['planet', 'planet', 'station', 'anomaly']);
  const richness = randInt(rng, 1, 4); // mineral yield band
  const finding = pick(rng, findingsFor(kind));
  const fuelCache = kind === 'station' ? randInt(rng, 6, 12) : (rng() < 0.15 ? randInt(rng, 3, 6) : 0);
  return {
    id: `${systemName}-${index}`,
    kind,
    name: `${systemName} ${['I', 'II', 'III'][index]}`,
    richness,
    finding,
    fuelCache,
    scanned: false,
    docked: false,
    // Small offset from the star, drawn in the system view.
    angle: rng() * Math.PI * 2,
    orbit: 26 + index * 20 + randInt(rng, 0, 8),
  };
}

export function generateSector(seed) {
  const rng = makeRng(seed);
  const systems = [];
  const names = shuffle(rng, NAME_A.map((a) => a + pick(rng, NAME_B)));
  let guard = 0;
  while (systems.length < SYSTEM_COUNT && guard < 4000) {
    guard += 1;
    const x = 60 + rng() * (MAP_W - 120);
    const y = 56 + rng() * (MAP_H - 112);
    const tooClose = systems.some((s) => Math.hypot(s.x - x, s.y - y) < 118);
    if (tooClose) continue;
    const name = names[systems.length];
    const siteCount = randInt(rng, 1, 3);
    const sites = [];
    for (let i = 0; i < siteCount; i += 1) sites.push(makeSite(rng, name, i));
    systems.push({
      id: systems.length,
      name,
      x,
      y,
      starColor: pick(rng, STAR_COLORS),
      starRadius: randInt(rng, 5, 9),
      sites,
      visited: false,
    });
  }
  // Home is the system closest to the lower-left, a natural survey start.
  let home = systems[0];
  for (const s of systems) {
    if (s.x - s.y < home.x - home.y) home = s;
  }
  home.visited = true;
  // Background starfield, also seeded so screenshots are stable.
  const stars = [];
  for (let i = 0; i < 220; i += 1) {
    stars.push({ x: rng() * MAP_W, y: rng() * MAP_H, r: rng() * 1.4 + 0.3, a: 0.25 + rng() * 0.75 });
  }
  return { seed, systems, homeId: home.id, stars };
}

export function jumpCost(from, to) {
  const d = Math.hypot(from.x - to.x, from.y - to.y);
  return Math.max(4, Math.ceil(d / 16));
}

export function totalSites(sector) {
  return sector.systems.reduce((sum, s) => sum + s.sites.length, 0);
}
