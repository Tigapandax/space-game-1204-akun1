// All canvas drawing: the dark sector with its nebulae and stars, planets and stations
// drawn as places, the lanternship with its thrust flame, scan and lantern-lit effects,
// the resource panel, the site list, and the discovery log. Pure presentation — it reads
// run state and view state and never changes the rules.

import { MAP_W, MAP_H, SITE_KINDS, CATALOG_TARGET, jumpCost } from './world-gen.js';
import { currentSystem, canRefine, lanternScore, MAX_FUEL, MAX_ENERGY, SCAN_ENERGY, REFINE_MINERALS, REFINE_FUEL } from './ship.js';
import { isMuted } from './audio.js';

export const VIEW_W = 1280;
export const VIEW_H = 480;
const PANEL_X = MAP_W;

const INK = '#e8f1ff';
const DIM = '#93a7c9';
const GOLD = '#ffd98a';
const CYAN = '#7ad0ff';
const PANEL_BG = '#0b1526';
const MAP_BG = '#050a16';

const STAR_TINTS = ['#cfe0ff', '#ffe9c4', '#ffd9e8', '#d8f4ff'];
const NEBULA_COLORS = ['46,140,160', '120,80,190', '190,130,60', '60,100,190'];
const ANOMALY_CORES = ['#e6c8ff', '#c8f0ff', '#ffd9f2'];
const PLANET_PALETTES = [
  { light: '#ffe3b0', base: '#e8b06a', band: '#c47f3d', dark: '#8a5426', glow: '232,176,106' },
  { light: '#ffffff', base: '#bfe3f2', band: '#8fc3dd', dark: '#5d8aa8', glow: '160,210,240' },
  { light: '#d8ffe9', base: '#7fd8b0', band: '#4fae7d', dark: '#2e7a52', glow: '120,220,170' },
  { light: '#ffd9b8', base: '#e08a5a', band: '#b05a34', dark: '#7c3c20', glow: '224,138,90' },
  { light: '#f0e2ff', base: '#c9a8f0', band: '#9a76d8', dark: '#64459c', glow: '190,150,240' },
  { light: '#ffe9f0', base: '#f2b8c6', band: '#d98aa0', dark: '#9c5a70', glow: '240,170,190' },
];

function bar(ctx, x, y, w, h, frac, color) {
  ctx.fillStyle = '#16263f';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
  ctx.strokeStyle = '#2c4468';
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line === '' ? word : `${line} ${word}`;
    if (ctx.measureText(trial).width > maxWidth && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

function sitePos(system, site, time) {
  return {
    x: system.x + Math.cos(site.angle + time * 0.15) * site.orbit,
    y: system.y + Math.sin(site.angle + time * 0.15) * site.orbit * 0.5,
  };
}

function drawPlanet(ctx, x, y, r, look, lightAngle, docked) {
  const pal = PLANET_PALETTES[look.palette];
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.3);
  glow.addColorStop(0, `rgba(${pal.glow},${docked ? 0.1 : 0.3})`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.3, 0, Math.PI * 2);
  ctx.fill();

  const ringBack = () => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(look.tilt);
    ctx.strokeStyle = pal.band;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = Math.max(1, r * 0.22);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.85, r * 0.52, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  };
  const ringFront = () => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(look.tilt);
    ctx.strokeStyle = pal.band;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = Math.max(1, r * 0.22);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.85, r * 0.52, 0, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  };
  if (look.style === 'ringed') ringBack();

  const lx = x + Math.cos(lightAngle) * r * 0.5;
  const ly = y + Math.sin(lightAngle) * r * 0.5;
  const body = ctx.createRadialGradient(lx, ly, r * 0.1, x, y, r * 1.25);
  body.addColorStop(0, pal.light);
  body.addColorStop(0.55, pal.base);
  body.addColorStop(1, pal.dark);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  if (look.style === 'banded' || look.style === 'ringed') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(look.tilt);
    ctx.fillStyle = pal.band;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(-r, -r * 0.52, r * 2, r * 0.26);
    ctx.globalAlpha = 0.38;
    ctx.fillRect(-r, -r * 0.08, r * 2, r * 0.34);
    ctx.globalAlpha = 0.45;
    ctx.fillRect(-r, r * 0.36, r * 2, r * 0.22);
    ctx.restore();
    ctx.globalAlpha = 1;
  } else if (look.style === 'cratered') {
    ctx.fillStyle = pal.dark;
    ctx.globalAlpha = 0.55;
    for (const [cx, cy, cr] of [[-0.3, -0.2, 0.22], [0.25, 0.3, 0.17], [0.4, -0.35, 0.13]]) {
      ctx.beginPath();
      ctx.arc(x + cx * r, y + cy * r, cr * r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(x, y - r * 0.78, r * 0.55, r * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  // Terminator: the night side, away from the star.
  ctx.fillStyle = 'rgba(2,6,14,0.4)';
  ctx.beginPath();
  ctx.arc(x - Math.cos(lightAngle) * r * 0.62, y - Math.sin(lightAngle) * r * 0.62, r * 0.95, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = pal.base;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (look.style === 'ringed') ringFront();
  if (docked) {
    ctx.fillStyle = 'rgba(6,12,8,0.45)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStation(ctx, x, y, r, look, time, docked) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(look.tilt + Math.sin(time * 0.3) * 0.03);
  ctx.strokeStyle = '#8aa4c8';
  ctx.lineWidth = Math.max(1, r * 0.18);
  ctx.beginPath();
  ctx.moveTo(-r * 1.7, 0);
  ctx.lineTo(r * 1.7, 0);
  ctx.stroke();
  const panel = (side) => {
    const broken = look.broken === side;
    ctx.save();
    ctx.translate(side === 0 ? -r * 1.25 : r * 1.25, 0);
    if (broken) ctx.rotate(0.55);
    ctx.fillStyle = broken ? '#2c3e58' : '#3a5a8c';
    const w = broken ? r * 0.55 : r * 0.95;
    ctx.fillRect(-w / 2, -r * 0.55, w, r * 1.1);
    ctx.strokeStyle = '#7aa0d0';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-w / 2, -r * 0.55, w, r * 1.1);
    ctx.restore();
  };
  panel(0);
  panel(1);
  ctx.fillStyle = '#d8e2f2';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8aa4c8';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.5);
  ctx.lineTo(0, -r * 1.25);
  ctx.stroke();
  ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(time * 2));
  ctx.fillStyle = '#ffb27a';
  ctx.beginPath();
  ctx.arc(0, -r * 1.35, Math.max(1, r * 0.16), 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore();
  if (docked) {
    ctx.fillStyle = 'rgba(6,12,8,0.4)';
    ctx.beginPath();
    ctx.arc(x, y, r * 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawAnomaly(ctx, x, y, r, look, time, docked) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
  glow.addColorStop(0, `rgba(190,140,255,${docked ? 0.08 : 0.28})`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d69aff';
  [0.55, 0.85, 1.15].forEach((k, i) => {
    ctx.globalAlpha = [0.85, 0.6, 0.4][i];
    ctx.lineWidth = 1.1;
    ctx.setLineDash([4, 3]);
    ctx.lineDashOffset = time * look.spin * 9 * (i % 2 === 0 ? 1 : -1);
    ctx.beginPath();
    ctx.arc(x, y, r * k, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r * (1.35 + 0.12 * Math.sin(time * 2.2)), 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = ANOMALY_CORES[look.core];
  ctx.beginPath();
  ctx.arc(x, y, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.12, 0, Math.PI * 2);
  ctx.fill();
  if (docked) {
    ctx.fillStyle = 'rgba(6,12,8,0.4)';
    ctx.beginPath();
    ctx.arc(x, y, r * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSiteIcon(ctx, site, x, y, r, time, lightAngle) {
  if (site.kind === 'planet') drawPlanet(ctx, x, y, r, site.look, lightAngle, site.docked);
  else if (site.kind === 'station') drawStation(ctx, x, y, r, site.look, time, site.docked);
  else drawAnomaly(ctx, x, y, r, site.look, time, site.docked);
}

function drawMap(ctx, run, view) {
  ctx.fillStyle = MAP_BG;
  ctx.fillRect(0, 0, MAP_W, MAP_H);
  for (const nebula of run.sector.nebulae) {
    const g = ctx.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.r);
    g.addColorStop(0, `rgba(${NEBULA_COLORS[nebula.hue]},${nebula.a})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(nebula.x - nebula.r, nebula.y - nebula.r, nebula.r * 2, nebula.r * 2);
  }
  for (const star of run.sector.stars) {
    ctx.globalAlpha = star.a;
    ctx.fillStyle = STAR_TINTS[star.tint];
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
    if (star.r > 1.25) {
      ctx.globalAlpha = star.a * 0.65;
      ctx.strokeStyle = STAR_TINTS[star.tint];
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(star.x - star.r * 3.2, star.y);
      ctx.lineTo(star.x + star.r * 3.2, star.y);
      ctx.moveTo(star.x, star.y - star.r * 3.2);
      ctx.lineTo(star.x, star.y + star.r * 3.2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  const here = currentSystem(run);
  const selected = run.sector.systems[view.selectedId];

  // Route line to the selected system, priced in fuel, with chevrons and a target ring.
  if (selected && selected.id !== run.at) {
    const cost = jumpCost(here, selected);
    const afford = run.fuel >= cost;
    ctx.strokeStyle = afford ? 'rgba(122,208,255,0.65)' : 'rgba(255,120,120,0.6)';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(here.x, here.y);
    ctx.lineTo(selected.x, selected.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const angle = Math.atan2(selected.y - here.y, selected.x - here.x);
    ctx.strokeStyle = afford ? 'rgba(122,208,255,0.9)' : 'rgba(255,150,150,0.9)';
    ctx.lineWidth = 1.8;
    for (const f of [0.32, 0.52, 0.72]) {
      const cx = here.x + (selected.x - here.x) * f;
      const cy = here.y + (selected.y - here.y) * f;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(-3, -4.5);
      ctx.lineTo(3.5, 0);
      ctx.lineTo(-3, 4.5);
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = afford ? CYAN : '#ff9a9a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(selected.x, selected.y, selected.starRadius + 10 + Math.sin(view.time * 3) * 1.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.arc(selected.x, selected.y, selected.starRadius + 16 + Math.sin(view.time * 3) * 1.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    const label = `jump −${cost} fuel`;
    ctx.font = 'bold 11px system-ui, sans-serif';
    const tw = ctx.measureText(label).width;
    const mx = (here.x + selected.x) / 2;
    const my = (here.y + selected.y) / 2 - 14;
    ctx.fillStyle = 'rgba(4,9,18,0.88)';
    ctx.strokeStyle = afford ? CYAN : '#ff9a9a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(mx - tw / 2 - 7, my - 9, tw + 14, 18, 9);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = afford ? CYAN : '#ff9a9a';
    ctx.fillText(label, mx, my + 4);
  }

  // Travel trail while the ship is in transit.
  if (view.transit) {
    ctx.strokeStyle = 'rgba(255,217,138,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(view.transit.fromX, view.transit.fromY);
    ctx.lineTo(view.shipX, view.shipY);
    ctx.stroke();
  }

  for (const system of run.sector.systems) {
    const isHere = system.id === run.at;
    const openSites = system.sites.filter((s) => !s.docked).length;
    // Star glow.
    const glow = ctx.createRadialGradient(system.x, system.y, 0, system.x, system.y, system.starRadius * 3.4);
    glow.addColorStop(0, system.starColor);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(system.x, system.y, system.starRadius * 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = system.starColor;
    ctx.beginPath();
    ctx.arc(system.x, system.y, system.starRadius, 0, Math.PI * 2);
    ctx.fill();

    if (isHere) {
      ctx.strokeStyle = 'rgba(147,167,201,0.18)';
      ctx.lineWidth = 1;
      for (const site of system.sites) {
        ctx.beginPath();
        ctx.ellipse(system.x, system.y, site.orbit, site.orbit * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Sites orbiting the star, drawn as places: banded planets, wrecked stations, anomalies.
    system.sites.forEach((site, i) => {
      const pos = sitePos(system, site, view.time);
      const r = isHere
        ? (site.kind === 'station' ? 7 : 7.5)
        : (site.kind === 'planet' ? 5 : site.kind === 'station' ? 4.6 : 4.8);
      const lightAngle = Math.atan2(system.y - pos.y, system.x - pos.x);
      drawSiteIcon(ctx, site, pos.x, pos.y, r, view.time, lightAngle);
      if (isHere && view.siteIndex === i) {
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r + 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    });

    ctx.save();
    ctx.shadowColor = 'rgba(2,5,10,0.9)';
    ctx.shadowBlur = 4;
    ctx.font = isHere ? 'bold 13px system-ui, sans-serif' : '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = isHere ? GOLD : INK;
    ctx.fillText(system.name, system.x, system.y - system.starRadius - 12);
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillStyle = openSites > 0 ? DIM : '#7fae7f';
    ctx.fillText(openSites > 0 ? `${openSites} site${openSites === 1 ? '' : 's'}` : 'all lit', system.x, system.y + system.starRadius + 42);
    ctx.restore();
  }

  // The lanternship: swept wings, canopy, wingtip lights, and a thrust flame in transit.
  const angle = view.transit ? view.transit.angle : -Math.PI / 2 + Math.sin(view.time * 0.8) * 0.12;
  ctx.save();
  ctx.translate(view.shipX, view.shipY);
  ctx.rotate(angle);
  ctx.scale(1.7, 1.7);
  const engine = ctx.createRadialGradient(-9, 0, 0, -9, 0, 9);
  engine.addColorStop(0, view.transit ? 'rgba(255,170,80,0.85)' : 'rgba(255,170,80,0.3)');
  engine.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = engine;
  ctx.beginPath();
  ctx.arc(-9, 0, 9, 0, Math.PI * 2);
  ctx.fill();
  if (view.transit) {
    const flicker = Math.sin(view.time * 28 + view.transit.t * 22) * 2.5;
    ctx.fillStyle = 'rgba(255,140,50,0.5)';
    ctx.beginPath();
    ctx.moveTo(-9, -4);
    ctx.lineTo(-20 - flicker, 0);
    ctx.lineTo(-9, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,232,170,0.95)';
    ctx.beginPath();
    ctx.moveTo(-9, -2.2);
    ctx.lineTo(-15 - flicker * 0.6, 0);
    ctx.lineTo(-9, 2.2);
    ctx.closePath();
    ctx.fill();
  }
  const hull = ctx.createLinearGradient(-9, 0, 13, 0);
  hull.addColorStop(0, '#cfe0f4');
  hull.addColorStop(1, '#ffffff');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(2, -3.2);
  ctx.lineTo(-4, -8.5);
  ctx.lineTo(-9, -6);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-9, 6);
  ctx.lineTo(-4, 8.5);
  ctx.lineTo(2, 3.2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,40,70,0.6)';
  ctx.lineWidth = 0.7;
  ctx.stroke();
  ctx.fillStyle = '#ffb27a';
  ctx.beginPath();
  ctx.arc(-4.5, -8, 1.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = CYAN;
  ctx.beginPath();
  ctx.arc(-4.5, 8, 1.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = CYAN;
  ctx.beginPath();
  ctx.ellipse(3.5, 0, 3.4, 1.9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(4.5, -0.6, 0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // The current system's name again, over the ship, so it never hides behind the hull.
  ctx.save();
  ctx.shadowColor = 'rgba(2,5,10,0.9)';
  ctx.shadowBlur = 4;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.fillText(here.name, here.x, here.y - here.starRadius - 12);
  ctx.restore();

  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.fillText('Click a system to plot a jump · S scan · D dock · F refine · R/N restart', 12, MAP_H - 10);
}

function drawFx(ctx, run, view) {
  const fx = view.fx;
  if (!fx) return;
  const system = run.sector.systems[fx.systemId];
  const site = system.sites[fx.siteIndex];
  const pos = sitePos(system, site, view.time);
  if (fx.kind === 'scan') {
    const r = 18 - fx.t * 10;
    ctx.strokeStyle = CYAN;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
    ctx.stroke();
    const a0 = fx.t * 9;
    ctx.fillStyle = 'rgba(122,208,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.arc(pos.x, pos.y, 18, a0, a0 + 1.4);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    return;
  }
  // Lantern lit: expanding rings, sparkles, and a banner that lands the moment.
  const core = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, 18);
  core.addColorStop(0, `rgba(255,217,138,${0.5 * (1 - fx.t)})`);
  core.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.globalAlpha = (1 - fx.t) * 0.9;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, 8 + fx.t * 58, 0, Math.PI * 2);
  ctx.stroke();
  const t2 = Math.max(0, fx.t - 0.18);
  ctx.globalAlpha = (1 - t2) * 0.6;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, 8 + t2 * 46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1 - fx.t;
  for (let i = 0; i < 10; i += 1) {
    const ang = i * 2.39996 + fx.siteIndex;
    const dist = 8 + fx.t * (30 + (i % 4) * 10);
    ctx.fillStyle = i % 2 === 0 ? GOLD : '#ffffff';
    ctx.beginPath();
    ctx.arc(pos.x + Math.cos(ang) * dist, pos.y + Math.sin(ang) * dist * 0.7, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const alpha = Math.max(0, Math.min(1, Math.sin(Math.PI * Math.min(1, fx.t * 1.12))));
  const label = `✦ LANTERN ${fx.catalog} LIT — ${fx.name}`;
  ctx.font = 'bold 13px system-ui, sans-serif';
  const tw = ctx.measureText(label).width;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(10,14,6,0.9)';
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(MAP_W / 2 - tw / 2 - 12, MAP_H - 48, tw + 24, 24, 12);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.fillText(label, MAP_W / 2, MAP_H - 32);
  ctx.globalAlpha = 1;
}

function button(ctx, view, id, x, y, w, h, label, enabled) {
  view.buttons.push({ id, x, y, w, h, enabled });
  ctx.fillStyle = enabled ? '#1d3a63' : '#131f33';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = enabled ? CYAN : '#2c4468';
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = enabled ? INK : '#5d7194';
  ctx.fillText(label, x + w / 2, y + h / 2 + 4);
}

function drawPanel(ctx, run, view) {
  ctx.fillStyle = PANEL_BG;
  ctx.fillRect(PANEL_X, 0, VIEW_W - PANEL_X, VIEW_H);
  ctx.strokeStyle = '#2c4468';
  ctx.beginPath();
  ctx.moveTo(PANEL_X + 0.5, 0);
  ctx.lineTo(PANEL_X + 0.5, VIEW_H);
  ctx.stroke();

  const x = PANEL_X + 16;
  const w = VIEW_W - PANEL_X - 32;

  ctx.textAlign = 'left';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillStyle = GOLD;
  ctx.fillText('TWELVE LANTERNS', x, 24);
  ctx.textAlign = 'right';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText(`sector seed ${run.sector.seed}${isMuted() ? ' · muted (M)' : ''}`, x + w, 24);
  ctx.textAlign = 'left';
  ctx.font = 'italic 11px system-ui, sans-serif';
  ctx.fillStyle = '#c9b98a';
  ctx.fillText('The fleet comes blind — light 12 lanterns.', x, 40);

  // Resource figures.
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(`Fuel ${run.fuel}/${MAX_FUEL}`, x, 58);
  bar(ctx, x + 118, 48, w - 118, 12, run.fuel / MAX_FUEL, run.fuel <= 18 ? '#ff9a6a' : '#ffd98a');
  if (run.fuel <= 18) {
    ctx.textAlign = 'right';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.fillStyle = '#ff9a6a';
    ctx.fillText('LOW FUEL', x + w, 44);
    ctx.textAlign = 'left';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = INK;
  }
  ctx.fillText(`Energy ${run.energy}/${MAX_ENERGY}`, x, 78);
  bar(ctx, x + 118, 68, w - 118, 12, run.energy / MAX_ENERGY, '#7ad0ff');
  ctx.fillText(`Minerals ${run.minerals}`, x, 98);
  ctx.fillText(`Lanterns lit ${run.catalog}/${CATALOG_TARGET}`, x + 138, 98);
  bar(ctx, x + 262, 88, w - 262, 12, run.catalog / CATALOG_TARGET, '#9fe8a8');

  const here = currentSystem(run);
  const selected = run.sector.systems[view.selectedId];
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(`At ${here.name}`, x, 122);
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText(`jumps ${run.jumps} · scans ${run.scans} · docks ${run.docks} · score ${lanternScore(run)}`, x + 120, 122);

  // Site list for the current system.
  here.sites.forEach((site, i) => {
    const rowY = 130 + i * 34;
    const isSel = view.siteIndex === i;
    ctx.fillStyle = isSel ? '#16263f' : '#0e1a2e';
    ctx.fillRect(x, rowY, w, 30);
    ctx.strokeStyle = isSel ? GOLD : '#22375a';
    ctx.strokeRect(x + 0.5, rowY + 0.5, w - 1, 29);
    drawSiteIcon(ctx, site, x + 16, rowY + 15, 6.5, view.time, -2.2);
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillStyle = INK;
    ctx.fillText(site.name, x + 32, rowY + 13);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = DIM;
    const detail = site.docked
      ? 'lantern lit ✓'
      : site.scanned
        ? `${SITE_KINDS[site.kind].label} · richness ${site.richness}/4${site.fuelCache > 0 ? ` · fuel +${site.fuelCache}` : ''}`
        : `${SITE_KINDS[site.kind].label} · unscanned`;
    ctx.fillText(detail, x + 32, rowY + 26);
    view.buttons.push({ id: `site:${i}`, x, y: rowY, w, h: 30, enabled: true });
  });
  let y = 130 + here.sites.length * 34 + 4;

  const site = here.sites[view.siteIndex];
  const bw = (w - 8) / 2;
  button(ctx, view, 'scan', x, y, bw, 25, `Scan (−${SCAN_ENERGY} energy)`, run.phase === 'play' && site && !site.scanned && run.energy >= SCAN_ENERGY);
  button(ctx, view, 'dock', x + bw + 8, y, bw, 25, 'Dock & light', run.phase === 'play' && site && !site.docked);
  y += 30;
  const jumpEnabled = run.phase === 'play' && selected && selected.id !== run.at && run.fuel >= jumpCost(here, selected);
  button(ctx, view, 'jump', x, y, bw, 25, selected && selected.id !== run.at ? `Jump to ${selected.name} (−${jumpCost(here, selected)})` : 'Jump (select system)', jumpEnabled);
  button(ctx, view, 'refine', x + bw + 8, y, bw, 25, `Refine ${REFINE_MINERALS}→+${REFINE_FUEL} fuel`, canRefine(run));
  y += 38;

  // Discovery log, newest first; lantern entries burn gold.
  ctx.textAlign = 'left';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillStyle = GOLD;
  ctx.fillText('DISCOVERY LOG', x, y);
  let ly = y + 16;
  for (let i = run.log.length - 1; i >= 0 && ly < VIEW_H - 30; i -= 1) {
    const entry = run.log[i];
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillStyle = entry.tag === 'lantern' ? GOLD : entry.tag === 'scan' ? '#a8dcff' : INK;
    ctx.fillText(entry.tag === 'lantern' ? `✦ ${entry.title}` : entry.title, x, ly);
    ly += 13;
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = DIM;
    for (const line of wrapText(ctx, entry.body, w)) {
      if (ly >= VIEW_H - 28) break;
      ctx.fillText(line, x, ly);
      ly += 13;
    }
    ly += 5;
  }
  if (ly >= VIEW_H - 28) {
    ctx.fillStyle = DIM;
    ctx.fillText('… earlier entries in the ship archive', x, VIEW_H - 6);
  }
}

function lanternDots(ctx, run, cy) {
  const spacing = 20;
  const startX = MAP_W / 2 - ((CATALOG_TARGET - 1) * spacing) / 2;
  for (let i = 0; i < CATALOG_TARGET; i += 1) {
    const lit = i < run.catalog;
    if (lit) {
      const g = ctx.createRadialGradient(startX + i * spacing, cy, 0, startX + i * spacing, cy, 10);
      g.addColorStop(0, 'rgba(255,217,138,0.5)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(startX + i * spacing, cy, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = lit ? GOLD : 'rgba(147,167,201,0.25)';
    ctx.beginPath();
    ctx.arc(startX + i * spacing, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawOverlay(ctx, run, view) {
  if (view.screen === 'play') return;
  ctx.fillStyle = 'rgba(4,8,18,0.78)';
  ctx.fillRect(0, 0, MAP_W, MAP_H);
  ctx.textAlign = 'center';
  if (view.screen === 'title') {
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillStyle = GOLD;
    ctx.fillText('TWELVE LANTERNS', MAP_W / 2, 140);
    lanternDots(ctx, run, 168);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = INK;
    const lines = [
      'The colony fleet is coming blind. You fly ahead of it in the last lanternship:',
      'light twelve lanterns — one at each discovery — before your tanks run dry,',
      'or the fleet arrives in the dark.',
      '',
      'Jump between systems (fuel by distance) · scan sites · dock to light the lantern',
      'Refine minerals at stations · Click a system to plot a jump · S scan · D dock · F refine',
      'Press ENTER or click to fly',
    ];
    lines.forEach((line, i) => ctx.fillText(line, MAP_W / 2, 206 + i * 24));
  } else if (view.screen === 'win') {
    ctx.font = 'bold 38px system-ui, sans-serif';
    ctx.fillStyle = '#9fe8a8';
    ctx.fillText('TWELVE LANTERNS LIT', MAP_W / 2, 160);
    lanternDots(ctx, run, 190);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = INK;
    ctx.fillText(`${run.catalog}/${CATALOG_TARGET} lanterns · ${run.jumps} jumps · ${run.fuel} fuel to spare · score ${lanternScore(run)}`, MAP_W / 2, 226);
    ctx.fillText('The fleet has its road home. Press R to fly this sector again, or N for a new sector', MAP_W / 2, 252);
  } else if (view.screen === 'stranded') {
    ctx.font = 'bold 38px system-ui, sans-serif';
    ctx.fillStyle = '#ff9a6a';
    ctx.fillText('THE LANTERNS GO DARK', MAP_W / 2, 160);
    lanternDots(ctx, run, 190);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = INK;
    ctx.fillText(`Tanks dry at ${currentSystem(run).name} · ${run.catalog}/${CATALOG_TARGET} lanterns lit · score ${lanternScore(run)}`, MAP_W / 2, 226);
    ctx.fillText('The fleet comes blind. Press R to try again, or N for a new sector', MAP_W / 2, 252);
  }
  ctx.textAlign = 'left';
}

export function draw(ctx, run, view) {
  view.buttons = [];
  drawMap(ctx, run, view);
  drawFx(ctx, run, view);
  drawPanel(ctx, run, view);
  drawOverlay(ctx, run, view);
}
