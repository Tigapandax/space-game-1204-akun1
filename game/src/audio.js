// Tiny WebAudio bleeps, all synthesized in code (no audio files). The context starts on the
// first user gesture, as browsers require; M toggles mute.

let ctx = null;
let muted = false;

export function ensureAudio() {
  if (ctx === null) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type = 'sine', gain = 0.08, when = 0, slideTo = null) {
  if (muted || !ensureAudio()) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export function sfxJump() {
  tone(180, 0.5, 'sawtooth', 0.05, 0, 620);
  tone(90, 0.5, 'sine', 0.07, 0, 240);
}

export function sfxScan() {
  tone(880, 0.12, 'sine', 0.07);
  tone(1320, 0.16, 'sine', 0.06, 0.1);
}

export function sfxDock() {
  tone(523, 0.14, 'triangle', 0.09);
  tone(659, 0.14, 'triangle', 0.09, 0.1);
  tone(784, 0.22, 'triangle', 0.09, 0.2);
}

export function sfxRefine() {
  tone(340, 0.2, 'square', 0.04, 0, 520);
}

export function sfxDeny() {
  tone(160, 0.18, 'square', 0.05);
}

export function sfxWin() {
  [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.09, i * 0.13));
}

export function sfxStranded() {
  tone(392, 0.4, 'sine', 0.08);
  tone(262, 0.6, 'sine', 0.08, 0.3);
}
