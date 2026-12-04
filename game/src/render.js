// All canvas drawing: the star chart, the survey ship with its drift trail, the resource
// panel, the site list, and the discovery log. Pure presentation — it reads run state and
// view state and never changes the rules.

import { MAP_W, MAP_H, SITE_KINDS, CATALOG_TARGET, jumpCost } from './world-gen.js';
import { currentSystem, canRefine, surveyScore, MAX_FUEL, MAX_ENERGY, SCAN_ENERGY, REFINE_MINERALS, REFINE_FUEL } from './ship.js';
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

function drawMap(ctx, run, view) {
  ctx.fillStyle = MAP_BG;
  ctx.fillRect(0, 0, MAP_W, MAP_H);
  for (const star of run.sector.stars) {
    ctx.globalAlpha = star.a;
    ctx.fillStyle = '#cfe0ff';
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const here = currentSystem(run);
  const selected = run.sector.systems[view.selectedId];

  // Route line to the selected system, priced in fuel.
  if (selected && selected.id !== run.at) {
    const cost = jumpCost(here, selected);
    ctx.strokeStyle = run.fuel >= cost ? 'rgba(122,208,255,0.65)' : 'rgba(255,120,120,0.6)';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(here.x, here.y);
    ctx.lineTo(selected.x, selected.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const mx = (here.x + selected.x) / 2;
    const my = (here.y + selected.y) / 2;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = run.fuel >= cost ? CYAN : '#ff9a9a';
    ctx.fillText(`jump −${cost} fuel`, mx, my - 8);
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
    const isSelected = selected && system.id === selected.id;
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

    // Site pips orbiting the star.
    system.sites.forEach((site, i) => {
      const sx = system.x + Math.cos(site.angle + view.time * 0.15) * site.orbit;
      const sy = system.y + Math.sin(site.angle + view.time * 0.15) * site.orbit * 0.5;
      ctx.fillStyle = site.docked ? '#3d5a3d' : SITE_KINDS[site.kind].color;
      ctx.beginPath();
      ctx.arc(sx, sy, site.kind === 'planet' ? 4.5 : 3.4, 0, Math.PI * 2);
      ctx.fill();
      if (isHere && view.siteIndex === i) {
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(sx, sy, 8, 0, Math.PI * 2);
        ctx.stroke();
      }
    });

    if (isSelected && !isHere) {
      ctx.strokeStyle = CYAN;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(system.x, system.y, system.starRadius + 9, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.font = isHere ? 'bold 13px system-ui, sans-serif' : '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = isHere ? GOLD : INK;
    ctx.fillText(system.name, system.x, system.y - system.starRadius - 12);
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillStyle = openSites > 0 ? DIM : '#5f7a5f';
    ctx.fillText(openSites > 0 ? `${openSites} site${openSites === 1 ? '' : 's'}` : 'surveyed', system.x, system.y + system.starRadius + 30);
  }

  // The survey ship: a small dart with a thrust flame when moving.
  const angle = view.transit ? view.transit.angle : -Math.PI / 2 + Math.sin(view.time * 0.8) * 0.12;
  ctx.save();
  ctx.translate(view.shipX, view.shipY);
  ctx.rotate(angle);
  ctx.scale(1.35, 1.35);
  if (view.transit) {
    ctx.fillStyle = 'rgba(255,180,90,0.9)';
    ctx.beginPath();
    ctx.moveTo(-8, -3.4);
    ctx.lineTo(-16 - Math.sin(view.time * 30) * 3, 0);
    ctx.lineTo(-8, 3.4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#f4f8ff';
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-8, -6);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-8, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = CYAN;
  ctx.beginPath();
  ctx.arc(2.5, 0, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.fillText('Click a system to plot a jump · S scan · D dock · F refine · R restart · N new sector', 12, MAP_H - 10);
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
  let y = 26;

  ctx.textAlign = 'left';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillStyle = GOLD;
  ctx.fillText('DRIFT SURVEY', x, y);
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText(`sector seed ${run.sector.seed}${isMuted() ? ' · muted (M)' : ''}`, x + 150, y);
  y += 14;

  // Resource figures.
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(`Fuel ${run.fuel}/${MAX_FUEL}`, x, y + 10);
  bar(ctx, x + 110, y, w - 110, 12, run.fuel / MAX_FUEL, run.fuel <= 18 ? '#ff9a6a' : '#ffd98a');
  y += 20;
  ctx.fillText(`Energy ${run.energy}/${MAX_ENERGY}`, x, y + 10);
  bar(ctx, x + 110, y, w - 110, 12, run.energy / MAX_ENERGY, '#7ad0ff');
  y += 20;
  ctx.fillText(`Minerals ${run.minerals}`, x, y + 10);
  ctx.fillText(`Catalog ${run.catalog}/${CATALOG_TARGET}`, x + 150, y + 10);
  bar(ctx, x + 248, y, w - 248, 12, run.catalog / CATALOG_TARGET, '#9fe8a8');
  y += 26;

  const here = currentSystem(run);
  const selected = run.sector.systems[view.selectedId];
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillStyle = INK;
  ctx.fillText(`At ${here.name}`, x, y);
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText(`jumps ${run.jumps} · scans ${run.scans} · docks ${run.docks} · score ${surveyScore(run)}`, x + 120, y);
  y += 8;

  // Site list for the current system.
  here.sites.forEach((site, i) => {
    const rowY = y + i * 34;
    const isSel = view.siteIndex === i;
    ctx.fillStyle = isSel ? '#16263f' : '#0e1a2e';
    ctx.fillRect(x, rowY, w, 30);
    ctx.strokeStyle = isSel ? GOLD : '#22375a';
    ctx.strokeRect(x + 0.5, rowY + 0.5, w - 1, 29);
    ctx.fillStyle = site.docked ? '#5f7a5f' : SITE_KINDS[site.kind].color;
    ctx.beginPath();
    ctx.arc(x + 14, rowY + 15, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillStyle = INK;
    ctx.fillText(site.name, x + 28, rowY + 13);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = DIM;
    const detail = site.docked
      ? 'logged ✓'
      : site.scanned
        ? `${SITE_KINDS[site.kind].label} · richness ${site.richness}/4${site.fuelCache > 0 ? ` · fuel +${site.fuelCache}` : ''}`
        : `${SITE_KINDS[site.kind].label} · unscanned`;
    ctx.fillText(detail, x + 28, rowY + 26);
    view.buttons.push({ id: `site:${i}`, x, y: rowY, w, h: 30, enabled: true });
  });
  y += here.sites.length * 34 + 6;

  const site = here.sites[view.siteIndex];
  const bw = (w - 8) / 2;
  button(ctx, view, 'scan', x, y, bw, 26, `Scan (−${SCAN_ENERGY} energy)`, run.phase === 'play' && site && !site.scanned && run.energy >= SCAN_ENERGY);
  button(ctx, view, 'dock', x + bw + 8, y, bw, 26, 'Dock & log', run.phase === 'play' && site && !site.docked);
  y += 34;
  const jumpEnabled = run.phase === 'play' && selected && selected.id !== run.at && run.fuel >= jumpCost(here, selected);
  button(ctx, view, 'jump', x, y, bw, 26, selected && selected.id !== run.at ? `Jump to ${selected.name} (−${jumpCost(here, selected)})` : 'Jump (select system)', jumpEnabled);
  button(ctx, view, 'refine', x + bw + 8, y, bw, 26, `Refine ${REFINE_MINERALS}→+${REFINE_FUEL} fuel`, canRefine(run));
  y += 40;

  // Discovery log, newest first.
  ctx.textAlign = 'left';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillStyle = GOLD;
  ctx.fillText('DISCOVERY LOG', x, y);
  y += 6;
  ctx.font = '11px system-ui, sans-serif';
  const logTop = y;
  let ly = y + 12;
  for (let i = run.log.length - 1; i >= 0 && ly < VIEW_H - 30; i -= 1) {
    const entry = run.log[i];
    ctx.fillStyle = INK;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText(entry.title, x, ly);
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
  void logTop;
}

function drawOverlay(ctx, run, view) {
  if (view.screen === 'play') return;
  ctx.fillStyle = 'rgba(4,8,18,0.78)';
  ctx.fillRect(0, 0, MAP_W, MAP_H);
  ctx.textAlign = 'center';
  if (view.screen === 'title') {
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillStyle = GOLD;
    ctx.fillText('DRIFT SURVEY', MAP_W / 2, 150);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = INK;
    const lines = [
      `Chart ${run.sector.systems.length} star systems and log ${CATALOG_TARGET} discoveries before the fuel runs out.`,
      'Jump between systems (fuel by distance), scan sites for richness and fuel caches,',
      'dock to bank minerals and write the discovery log. Refine minerals at stations.',
      '',
      'Click a system to plot a jump · S scan · D dock · F refine · M mute',
      'Press ENTER or click to begin the survey',
    ];
    lines.forEach((line, i) => ctx.fillText(line, MAP_W / 2, 196 + i * 24));
  } else if (view.screen === 'win') {
    ctx.font = 'bold 38px system-ui, sans-serif';
    ctx.fillStyle = '#9fe8a8';
    ctx.fillText('CATALOG COMPLETE', MAP_W / 2, 170);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = INK;
    ctx.fillText(`${run.catalog}/${CATALOG_TARGET} discoveries · ${run.jumps} jumps · ${run.fuel} fuel to spare · score ${surveyScore(run)}`, MAP_W / 2, 210);
    ctx.fillText('Press R to survey this sector again, or N for a new sector', MAP_W / 2, 244);
  } else if (view.screen === 'stranded') {
    ctx.font = 'bold 38px system-ui, sans-serif';
    ctx.fillStyle = '#ff9a6a';
    ctx.fillText('STRANDED', MAP_W / 2, 170);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = INK;
    ctx.fillText(`Tanks dry at ${currentSystem(run).name} · ${run.catalog}/${CATALOG_TARGET} discoveries logged · score ${surveyScore(run)}`, MAP_W / 2, 210);
    ctx.fillText('The beacon keeps blinking. Press R to try again, or N for a new sector', MAP_W / 2, 244);
  }
  ctx.textAlign = 'left';
}

export function draw(ctx, run, view) {
  view.buttons = [];
  drawMap(ctx, run, view);
  drawPanel(ctx, run, view);
  drawOverlay(ctx, run, view);
}
