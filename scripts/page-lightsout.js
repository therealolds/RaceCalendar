/* Lights Out: F1 start-lights reaction game.
   You sit on the grid in the red car. Five pairs of lights come on one after
   the other; after a random hold (0–5 s) they all go out and the stopwatch
   runs until you tap. That is also when your car moves: the others don't wait. */

import { initShell } from './ui.js';
import {
  PAINTS, makeView, drawSetting, drawGantry, drawLights, drawRival, drawPuffs, drawCockpit
} from './lightsout-scene.js';

const COLS = 5;
const STEP_MS = 900;                 // per-column light-up cadence
const HOLD_MS = 5000;                // longest wait once all are lit
const LAUNCH_S = 2.1;                // how long we watch the start
const LOCKOUT = 450;                 // ms before a tap starts another round
const BEST_KEY = 'rc-lightsout-best';

// the grid around us: [across, ahead] in metres, our own slot being [0, 0]
const GRID = [[-2.5, 7.5], [2.6, 10.5], [-2.5, 15.5], [2.6, 18], [2.6, -5], [-2.5, -8]];
const NUMBERS = [12, 4, 18, 9, 22, 30];

const stage = document.getElementById('stage');
const canvas = document.getElementById('grid');
const ctx = canvas.getContext('2d');
const clockEl = document.getElementById('clock');
const toast = document.getElementById('toast');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlaySub = document.getElementById('overlay-sub');
const statusEl = document.getElementById('status');
const bestEl = document.getElementById('best');

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const load = key => { try { return localStorage.getItem(key); } catch { return null; } };
const save = (key, val) => { try { localStorage.setItem(key, val); } catch { /* private mode */ } };

let W = 0, H = 0, dpr = 1;
let phase = 'idle';   // idle | wait (lights sequence + hold) | go | launch | jump | done
let raf = 0, lastT = 0;
let startAt = 0, goAt = 0, t0 = 0, tapAt = 0;
let lit = 0;
let me = { z: 0, v: 0, push: 0, roll: 0 };
let rivals = [], puffs = [];
let revs = 0.25;
let result = ['', ''];
// The view from our slot, ready made: with the lights off, and with the first
// `glowing` columns on. Going dark must cost nothing but a copy.
const dark = document.createElement('canvas'), glow = document.createElement('canvas');
let ready = false, glowing = 0;

// --- The grid --------------------------------------------------------------

function lineUp() {
  me = { z: 0, v: 0, push: 0, roll: 0 };
  puffs = [];
  lit = 0;
  rivals = GRID.map(([x, z], i) => ({
    x, z, v: 0, num: NUMBERS[i], paint: PAINTS[i], roll: 0, shake: 0,
    react: 0.21 + Math.random() * 0.16, push: 8.6 + Math.random() * 1.4
  }));
}

function smoke(x, z) {
  for (const s of [-0.74, 0.74]) {
    if (puffs.length < 60 && Math.random() < 0.5) puffs.push({ x: x + s + (Math.random() - 0.5) * 0.3, z: z - 0.4, r: 0.14, life: 0.9 });
  }
}

function step(dt, now) {
  for (const p of puffs) { p.life -= dt * 1.5; p.r += dt * 0.7; }
  puffs = puffs.filter(p => p.life > 0);
  const running = phase === 'go' || phase === 'launch';
  const since = running ? (now - t0) / 1000 : -1;
  for (const c of rivals) {
    c.shake = Math.sin(now / 17 + c.num) * 0.8;
    if (since < c.react) continue;
    c.v += c.push * dt;
    c.z += c.v * dt;
    c.roll += c.v * dt * 100;
    if (since < c.react + 0.7) smoke(c.x, c.z);
  }
  if (phase === 'launch') me.v += me.push * dt;
  if (phase === 'jump') me.v = Math.max(0, me.v - 9 * dt);
  me.z += me.v * dt;
  me.roll += me.v * dt * 60;
  const want = phase === 'wait' ? 0.35 + 0.09 * lit : phase === 'go' ? 0.86 : phase === 'launch' ? 0.95 : 0.25;
  revs += (want + 0.03 * Math.sin(now / 60) - revs) * Math.min(1, dt * 7);
}

// --- Drawing ---------------------------------------------------------------

const SLOTS = [[0, 0], ...GRID];

function fromSlot(v) {
  if (!ready) {
    for (const c of [dark, glow]) {
      c.width = canvas.width;
      c.height = canvas.height;
      c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    const c = dark.getContext('2d');
    drawSetting(c, v, SLOTS);
    drawGantry(c, v, 0);
    ready = true;
    glowing = 0;
  }
  if (!lit) return dark;
  if (glowing !== lit) {
    const c = glow.getContext('2d');
    if (!glowing || lit < glowing) {
      c.drawImage(dark, 0, 0, W, H);
      glowing = 0;
    }
    drawLights(c, v, glowing, lit);
    glowing = lit;
  }
  return glow;
}

function draw(now = 0) {
  const v = makeView(W, H, me.z);
  if (me.z === 0) {
    ctx.drawImage(fromSlot(v), 0, 0, W, H);
  } else {
    drawSetting(ctx, v, SLOTS);
    drawGantry(ctx, v, lit);
  }
  // the cars never pass behind the towers or as high as the lights
  for (const c of [...rivals].sort((a, b) => b.z - a.z)) drawRival(ctx, v, c);
  drawPuffs(ctx, v, puffs);
  const alive = phase !== 'idle' && phase !== 'done', kick = phase === 'launch' ? Math.max(0, 1 - (now - tapAt) / 500) : 0;
  drawCockpit(ctx, W, H, {
    revs, speed: clamp(me.v / 40, 0, 1), roll: me.roll,
    jx: alive ? Math.sin(now / 19) * 0.7 : 0,
    jy: 4 + (alive ? Math.sin(now / 13) * 0.8 : 0) + kick * 9
  });
}

function frame(t) {
  const now = performance.now(), dt = clamp((t - lastT) / 1000, 0, 0.05);
  lastT = t;
  if (phase === 'wait') {
    lit = clamp(Math.floor((now - startAt) / STEP_MS), 0, COLS);
    if (now >= goAt) {
      phase = 'go';
      lit = 0;
      draw(now);
      t0 = performance.now();        // the picture without lights is on its way
      stage.classList.add('is-go');
      statusEl.textContent = 'GO!';
      raf = requestAnimationFrame(frame);
      return;
    }
  }
  step(dt, now);
  draw(now);
  if (phase === 'go') clockEl.textContent = ((now - t0) / 1000).toFixed(3);
  if ((phase === 'launch' && now - tapAt > LAUNCH_S * 1000) || (phase === 'jump' && now - tapAt > 700)) {
    settle();
    return;
  }
  raf = requestAnimationFrame(frame);
}

// --- Rounds ----------------------------------------------------------------

function showBest() {
  const best = Number(load(BEST_KEY));
  if (best > 0) {
    bestEl.hidden = false;
    bestEl.textContent = `♛ Personal best: ${(best / 1000).toFixed(3)} s`;
  }
}

function idle() {
  cancelAnimationFrame(raf);
  phase = 'idle';
  stage.classList.remove('is-go', 'is-jump');
  toast.classList.remove('is-on');
  clockEl.textContent = '0.000';
  statusEl.textContent = 'On the grid';
  overlayTitle.textContent = 'Lights Out';
  overlaySub.textContent = 'Tap to start, then again when the lights go out';
  overlay.hidden = false;
  revs = 0.25;
  lineUp();
  draw();
}

function start() {
  cancelAnimationFrame(raf);
  lineUp();
  phase = 'wait';
  stage.classList.remove('is-go', 'is-jump');
  toast.classList.remove('is-on');
  overlay.hidden = true;
  clockEl.textContent = '0.000';
  statusEl.textContent = 'Wait for lights out…';
  startAt = performance.now();
  goAt = startAt + STEP_MS * COLS + Math.random() * HOLD_MS;
  lastT = startAt;
  raf = requestAnimationFrame(frame);
}

function verdict(ms) {
  if (ms < 200) return 'Pole position reflexes!';
  if (ms < 260) return 'Podium material.';
  if (ms < 330) return 'Solid club racer.';
  if (ms < 450) return 'Sunday driver.';
  return 'Still warming the tyres…';
}

function say(title, sub) {
  toast.innerHTML = `${title}<small>${sub}</small>`;
  toast.classList.remove('is-on');
  void toast.offsetWidth;            // restart the animation
  toast.classList.add('is-on');
}

function finish(at) {
  const ms = at - t0;
  phase = 'launch';
  tapAt = performance.now();
  me.push = clamp(14 - (ms - 180) / 45, 7.5, 14);     // a good start passes cars
  const time = `${(ms / 1000).toFixed(3)} s`;
  clockEl.textContent = (ms / 1000).toFixed(3);
  const best = Number(load(BEST_KEY)) || Infinity;
  let words = verdict(ms);
  if (ms < best) {
    save(BEST_KEY, String(Math.round(ms)));
    words = '★ New personal best!';
  }
  result = [time, `${words} Tap to go again.`];
  statusEl.textContent = words;
  say(time, words);
  showBest();
}

function jumpStart() {
  phase = 'jump';
  tapAt = performance.now();
  me.v = 3.6;                        // over the slot, then hard on the brakes
  stage.classList.add('is-jump');
  clockEl.textContent = '—';
  statusEl.textContent = 'Jump start!';
  result = ['Jump start!', 'Drive-through penalty — tap to retry.'];
}

// the show is over: leave the last picture under the result
function settle() {
  phase = 'done';
  toast.classList.remove('is-on');
  [overlayTitle.textContent, overlaySub.textContent] = result;
  overlay.hidden = false;
}

function resize() {
  const rect = canvas.getBoundingClientRect(), d = window.devicePixelRatio || 1;
  const w = Math.round(rect.width), h = Math.round(rect.height);
  if (!w || !h || (w === W && h === H && d === dpr)) return;
  W = w;
  H = h;
  dpr = d;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ready = false;
  draw(performance.now());
}

// --- Input -----------------------------------------------------------------

// pointerdown (not click), and the moment the event itself carries: drawing
// may keep us from hearing about it for a few milliseconds
function tap(e) {
  const now = performance.now();
  const at = e.timeStamp > 0 && e.timeStamp <= now ? e.timeStamp : now;
  if (phase === 'go' && at >= t0) finish(at);
  else if (phase === 'go' || phase === 'wait') jumpStart();
  else if (phase === 'idle' || now - tapAt > LOCKOUT) start();
}

stage.addEventListener('pointerdown', tap);
stage.addEventListener('contextmenu', e => e.preventDefault());
stage.addEventListener('keydown', e => {
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    if (!e.repeat) tap(e);
  }
});
window.addEventListener('resize', resize);
// out of sight nothing is drawn, so a round can't go on
document.addEventListener('visibilitychange', () => {
  if (document.hidden && (phase === 'wait' || phase === 'go')) idle();
});

initShell('more');
showBest();
lineUp();
resize();
idle();
document.fonts?.ready.then(() => { ready = false; if (phase === 'idle') draw(); });
