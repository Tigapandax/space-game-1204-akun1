// Boot: build the sector from the seed, wire input, and run the frame loop. Screenshot
// mode (?shot=cover|arrive|discovery|end) stages one deterministic frame and stops.

import { generateSector } from './world-gen.js';
import { newRun } from './ship.js';
import { draw, VIEW_W, VIEW_H } from './render.js';
import { newView, updateView, handleClick, handleKey } from './ui.js';
import { stageShot } from './shots.js';

const DEFAULT_SEED = 20261204;

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || DEFAULT_SEED;
const shot = params.get('shot');

let run = newRun(generateSector(seed));
let view = newView(run);

const controls = {
  restart() {
    run = newRun(generateSector(run.sector.seed));
    view = newView(run);
    view.screen = 'play';
  },
  newSector() {
    const nextSeed = (run.sector.seed * 1103515245 + 12345) % 2147483648;
    run = newRun(generateSector(nextSeed));
    view = newView(run);
    view.screen = 'play';
  },
};

if (shot) {
  view = stageShot(shot, run);
  draw(ctx, run, view);
  document.title = `shot:${shot} catalog=${run.catalog} fuel=${run.fuel} phase=${run.phase}`;
} else {
  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    const mx = ((event.clientX - rect.left) / rect.width) * VIEW_W;
    const my = ((event.clientY - rect.top) / rect.height) * VIEW_H;
    handleClick(run, view, mx, my, controls);
  });
  window.addEventListener('keydown', (event) => {
    if (['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
    handleKey(run, view, event.key, controls);
  });

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    updateView(run, view, dt);
    draw(ctx, run, view);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
