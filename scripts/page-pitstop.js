/* Pit Stop: a whole stop, from braking to driving off.
   Seen from above, the car comes up the pit lane and you stop it with its
   nose on the yellow line. Tap a wheel to change it: drag the alignment ring
   over it, unwind the old one, wind on the fresh one that rolls in. Back
   above, do the other three, then send the car away. The stopwatch runs from
   standstill to "go". The further from the line you stopped, the smaller the
   margin on every wheel. Pro differs in one thing only: the wheels sway. */

import { initShell } from './ui.js';
import {
  CAR_LEN, WHEELS, drawLane, drawSkids, drawSmoke, drawCar, drawSpare, drawMan, drawSign
} from './pitstop-scene.js';
import { drawSide, drawWheelSide, drawPointer, drawGun } from './pitstop-side.js';

const MODE_KEY = 'rc-pitstop-mode';
const ROLL_V = 950;       // wheel roll-in / roll-out speed, px/s

const SPEED = 430;        // arrival, world units/s…
const VARY = 0.07;        // …give or take this share
// as shares of the wheel radius, after a perfect stop and after the worst one:
const MARGIN = [0.2, 0.09];     // centre error the gun forgives
const PRO_SWAY = [0.07, 0.3];   // how far the wheel wanders, pro only
const BRAKES = 1000;      // deceleration, world units/s²
const CM = 1.8;           // one world unit on the ground
const SPOT_ON = 12;       // cm from the line that still count as perfect
const WORST = 110;        // from here on the wheels can't get any harder
const TOO_FAR = 260;      // out of the crew's reach: the stop is lost
const IRIS_S = 0.22;      // opening and closing the wheel view
const FLASH_S = 0.3;      // the gun biting, after a clean hit
const HEAD_START = 0.9;   // seconds before the car comes into view
const LOCKOUT = 600;      // ms after a mistake during which taps don't restart

const canvas = document.getElementById('pit');
const ctx = canvas.getContext('2d');
const stage = document.getElementById('stage');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlaySub = document.getElementById('overlay-sub');
const toast = document.getElementById('toast');
const clockEl = document.getElementById('pit-clock');
const statusEl = document.getElementById('pit-status');
const mainBtn = document.getElementById('pit-main');
const gunUnwind = document.getElementById('gun-unwind');
const gunWind = document.getElementById('gun-wind');
const modeSeg = document.getElementById('pit-mode');
const modeBtns = [...modeSeg.querySelectorAll('.seg__btn')];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const load = key => { try { return localStorage.getItem(key); } catch { return null; } };
const save = (key, val) => { try { localStorage.setItem(key, val); } catch { /* private mode */ } };

let W = 0, H = 0;
let R = 70;               // wheel radius in the wheel view, set from the canvas size
let mode = load(MODE_KEY) === 'pro' ? 'pro' : 'amateur';
let phase = 'ready';      // ready | arrive | service | change | leave | done | crash
let raf = 0, lastT = 0, t0 = 0, endedAt = -Infinity;
let time = 0;             // seconds since the run began, for idle movements

// the view from above
let car = null;           // { y, v, roll, braking, stopY }
let done = [];            // per wheel
let crew = 0;             // 0 waiting at their places … 1 working on the car
let zoom = 0;             // 0 the whole pit lane … 1 close on the car
let skids = [], puffs = [];
let pick = -1;            // wheel chosen with the keyboard
let offCm = 0;            // how far from the line we stopped, + is long
let strain = 0;           // 0 perfect stop … 1 worst: sets margin and sway

// the wheel view
let at = 0;               // wheel being changed
let iris = 0;             // 0 closed … 1 open
let action = 'unwind';    // what the gun does next: unwind | wind
let hub = null;           // where the hub is, and is moving to: { x, y, fx, fy, tx, ty, t }
let wheel = null;         // { x, y, ang, worn, mode: seated|in|out }
let outline = { x: 0, y: 0 };
let drag = null;          // pointer id + grab offset while dragging the ring
let flashT = 0, flashX = 0, flashY = 0;  // green ring after a clean hit

const allDone = () => done.every(Boolean);
const margin = () => R * mix(...MARGIN, strain);

// --- Views -----------------------------------------------------------------------

// Up the canvas is up the lane; on a wide canvas the scene lies on its side
// and the car runs left to right.
function camera() {
  const side = W > H * 1.1;
  const along = side ? W : H, across = side ? H : W;
  const far = Math.min(along / 760, across / 250), near = Math.min(along / 330, across / 300);
  const t = ease(zoom), sc = mix(far, near, t);
  return { side, along, across, sc, y: mix(0.24 * along / far, (car ? car.y : 0) + CAR_LEN / 2, t) };
}

function toScreen(cam, x, y) {
  const u = x * cam.sc, v = (y - cam.y) * cam.sc;
  return cam.side ? { x: W / 2 - v, y: H / 2 + u } : { x: W / 2 + u, y: H / 2 + v };
}

const wheelOnScreen = i => toScreen(camera(), WHEELS[i].x, car.y + WHEELS[i].y);

// --- Wheel placement -----------------------------------------------------------

// a random spot clear of the edges and not already under the ring —
// no free hits
function randomSpot() {
  const m = R + 16;
  for (let i = 0; i < 20; i++) {
    const x = m + Math.random() * (W - 2 * m);
    const y = m + Math.random() * (H - 2 * m);
    if (dist(x, y, outline.x, outline.y) > R * 1.6) return { x, y };
  }
  return { x: W / 2, y: H / 2 };
}

// the old wheel is already on the car, so it just appears
function seatWheel() {
  const { x, y } = randomSpot();
  hub = { x, y, fx: x, fy: y, tx: x, ty: y, t: 1 };
  wheel = { x, y, ang: Math.random() * 6, worn: true, mode: 'seated' };
}

// with the old wheel off, we shift our stance: the bare hub ends up elsewhere
function shiftHub() {
  const p = randomSpot();
  hub = { ...hub, fx: hub.x, fy: hub.y, tx: p.x, ty: p.y, t: 0 };
}

// the fresh wheel rolls in from the right, onto the hub
function rollInWheel() {
  wheel = { x: W + R + 10, y: hub.ty, ang: 0, worn: false, mode: 'in' };
}

// pro only: car and wheel won't keep still
function sway() {
  const reach = mode === 'pro' ? R * mix(...PRO_SWAY, strain) : 0;
  return { x: Math.sin(time * 2.6) * reach, y: Math.sin(time * 1.9 + 1) * reach * 0.7 };
}

function wheelPos() {
  const s = sway();
  return { x: wheel.x + s.x, y: wheel.y + s.y };
}

// --- Simulation ------------------------------------------------------------------

function step(dt) {
  time += dt;
  flashT = Math.max(0, flashT - dt);
  iris = clamp(iris + (phase === 'change' ? dt : -dt) / IRIS_S, 0, 1);
  for (const p of puffs) { p.life -= dt * 1.3; p.r += dt * 26; p.x += p.vx * dt; }
  puffs = puffs.filter(p => p.life > 0);

  if (phase === 'arrive') rollIn(dt);
  else if (phase === 'service' || phase === 'change') {
    zoom = Math.min(1, zoom + dt / 0.5);
    crew = Math.min(1, crew + dt / 0.4);
  } else if (phase === 'leave') {
    crew = Math.max(0, crew - dt / 0.3);
    zoom = Math.max(0, zoom - dt / 0.8);
    car.v += 900 * dt;
    car.y -= car.v * dt;
    car.roll -= car.v * dt;
    if (time < car.spinUntil) {
      for (const s of skids.slice(-2)) s[1] = car.y + WHEELS[2].y;
      smoke(car.y + 214);
    }
    if (car.y < -900) result();
  }

  if (phase !== 'change') return;
  hub.t = Math.min(1, hub.t + dt / 0.28);
  hub.x = mix(hub.fx, hub.tx, ease(hub.t));
  hub.y = mix(hub.fy, hub.ty, ease(hub.t));
  if (wheel.mode === 'in') {
    wheel.x -= ROLL_V * dt;
    wheel.ang -= ROLL_V * dt / R;         // rolling, not sliding
    if (wheel.x <= hub.x && hub.t === 1) { wheel.x = hub.x; wheel.mode = 'seated'; }
  } else if (wheel.mode === 'out') {
    wheel.x -= ROLL_V * 1.2 * dt;
    wheel.ang -= ROLL_V * 1.2 * dt / R;
    if (wheel.x < -R - 24) rollInWheel(); // old one gone, fresh one arrives
  }
}

function rollIn(dt) {
  if (car.braking) car.v = Math.max(0, car.v - BRAKES * dt);
  car.y -= car.v * dt;
  if (!car.braking) {
    car.roll -= car.v * dt;
    if (car.y < -CAR_LEN - 260) fail('through');
    return;
  }
  for (const [i, s] of skids.entries()) s[1] = Math.max(car.stopY, car.y) + WHEELS[i].y;
  smoke(car.y + 200);
  if (car.v === 0 || car.y <= car.stopY) stopped();
}

function smoke(y) {
  for (const s of [-1, 1]) {
    if (puffs.length < 60) puffs.push({ x: s * 46, y, r: 6, life: 0.8, vx: s * (10 + Math.random() * 30) });
  }
}

// --- Rendering -------------------------------------------------------------------

const CREW = ['#2f5d8a', '#3c6b98', '#2f5d8a', '#3c6b98'];

// a mechanic runs between his place by the box and his job at the car
function man(home, job, pose, color) {
  const t = ease(crew), moving = crew > 0 && crew < 1;
  const x = mix(home[0], job[0], t), y = mix(home[1], job[1], t);
  drawMan(ctx, x, y, mix(home[2], job[2], t), moving ? 'wait' : crew ? pose : phase === 'leave' ? 'cheer' : 'wait',
    color, moving ? Math.sin(time * 26) : 0);
}

function drawTop() {
  const cam = camera(), { sc, side } = cam;
  const hu = cam.across / 2 / sc, hv = cam.along / 2 / sc;
  ctx.save();
  ctx.translate(W / 2, H / 2);
  if (side) ctx.rotate(Math.PI / 2);
  ctx.scale(sc, sc);
  ctx.translate(0, -cam.y);

  const v = car ? car.v0 : SPEED;
  drawLane(ctx, { x0: -hu, x1: hu, y0: cam.y - hv, y1: cam.y + hv }, v * v / (2 * BRAKES));
  drawSkids(ctx, skids);
  WHEELS.forEach((w, i) => drawSpare(ctx, Math.sign(w.x) * 128, w.y + (i < 2 ? -34 : 34), done[i]));

  const y = car ? car.y : 0;
  if (car) {
    drawCar(ctx, {
      y, roll: car.roll, up: ease(crew),
      wheels: WHEELS.map((w, i) => done[i] ? 'new' : phase === 'change' && i === at && action === 'wind' ? 'none' : 'old')
    });
  }
  drawSmoke(ctx, puffs);
  WHEELS.forEach((w, i) => {
    const s = Math.sign(w.x), turn = -s * Math.PI / 2;
    man([s * 104, w.y, turn], done[i] ? [s * 100, y + w.y, turn] : [s * 86, y + w.y, turn],
      done[i] ? 'cheer' : 'work', CREW[i]);
  });
  man([112, -34, -Math.PI / 2], [0, y - 34, Math.PI], 'work', '#4a4438');            // jacks
  man([112, 262, -Math.PI / 2], [0, y + CAR_LEN + 34, 0], 'work', '#4a4438');
  const go = phase === 'leave' || (phase === 'service' && allDone());
  drawMan(ctx, -124, -44, Math.PI / 2, 'wait', '#a5352a');
  drawSign(ctx, -124, -34, go, phase === 'leave' ? 1 - crew : 0, side ? -Math.PI / 2 : 0);
  ctx.restore();

  if (phase === 'arrive' && !car.seen) drawComing(cam);
  if (phase === 'service' && crew > 0.5) drawMarks();
}

// chevrons where the car is about to appear
function drawComing(cam) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 5;
  for (let n = 0; n < 3; n++) {
    const p = toScreen(cam, 0, cam.y + cam.along / 2 / cam.sc - (22 + n * 16) / cam.sc);
    ctx.strokeStyle = `rgba(242,194,48,${(0.35 + 0.65 * Math.max(0, Math.sin(time * 11 - n * 1.1))).toFixed(2)})`;
    ctx.beginPath();
    for (const [a, b] of [[-14, 9], [0, 0], [14, 9]]) {
      ctx.lineTo(p.x + (cam.side ? -b : a), p.y + (cam.side ? a : b));
    }
    ctx.stroke();
  }
}

// rings on the wheels still to change, ticks on the finished ones
function drawMarks() {
  WHEELS.forEach((w, i) => {
    const p = wheelOnScreen(i), r = 34 * camera().sc;
    ctx.lineCap = 'round';
    if (done[i]) {
      ctx.fillStyle = '#2f7d3f';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fdfcf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x - 5, p.y); ctx.lineTo(p.x - 1, p.y + 4.5); ctx.lineTo(p.x + 5.5, p.y - 4.5);
      ctx.stroke();
      return;
    }
    const grow = 1 + 0.07 * Math.sin(time * 6);
    ctx.strokeStyle = 'rgba(20,17,11,0.55)';
    ctx.lineWidth = i === pick ? 9 : 6;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * grow, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = i === pick ? '#fdfcf8' : '#f2c230';
    ctx.lineWidth = i === pick ? 5 : 3;
    ctx.stroke();
  });
}

// The alignment ring: wheel-sized outside; inside, the margin itself — the
// gun bites when the gold hub is all within it. Red once it went wrong.
function drawOutline() {
  const circles = [R, R * 0.15 + margin() + 1.25];
  for (const [width, color] of [[6, 'rgba(20,17,11,0.6)'], [2.5, phase === 'crash' ? '#ff4a30' : '#fdfcf8']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    for (const r of circles) {
      ctx.beginPath();
      ctx.arc(outline.x, outline.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawBay() {
  const s = sway(), axle = { x: hub.x + s.x, y: hub.y + s.y };
  drawSide(ctx, W, H, axle, R, at, done, time);
  if (wheel.x > -R - 20 && wheel.x < W + R + 20) {
    const p = wheelPos();
    if (wheel.mode !== 'seated') {        // its shadow on the ground as it rolls
      ctx.fillStyle = 'rgba(20,17,11,0.3)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + R, R * 0.8, R * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    drawWheelSide(ctx, p.x, p.y, R, wheel.ang, wheel.worn, wheel.mode !== 'out');
  }
  if (action === 'unwind') drawPointer(ctx, W, axle, R, at, time);
  drawOutline();
  if (flashT > 0) {
    drawGun(ctx, flashX, flashY, R, ease(1 - flashT / FLASH_S));
    ctx.strokeStyle = `rgba(103, 201, 120, ${(flashT / FLASH_S).toFixed(3)})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(flashX, flashY, R * 1.08, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function draw() {
  if (iris < 1) drawTop();
  if (iris <= 0) return;
  ctx.save();
  if (iris < 1) {                         // the wheel view opens out of the wheel
    const p = wheelOnScreen(at), r = ease(iris) * Math.hypot(W, H);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.clip();
  }
  drawBay();
  ctx.restore();
}

// buttons and status line follow the phase
function hud() {
  const change = phase === 'change' || (phase === 'crash' && iris > 0);
  const go = phase === 'service' && allDone();
  const left = done.filter(d => !d).length;
  mainBtn.hidden = change;
  gunUnwind.hidden = gunWind.hidden = !change;
  mainBtn.textContent = phase === 'arrive' ? 'Brake!' : phase === 'service' ? (go ? 'Go!' : 'Tap a wheel')
    : phase === 'leave' ? 'Go!' : 'Start';
  mainBtn.disabled = (phase === 'arrive' && (!car.seen || car.braking)) || (phase === 'service' && !(go && iris === 0)) || phase === 'leave';
  mainBtn.classList.toggle('is-hint', go && iris === 0);
  gunUnwind.disabled = gunWind.disabled = phase === 'change' && (iris < 1 || wheel.mode !== 'seated');
  stage.dataset.view = change ? 'wheel' : 'top';
  const text = phase === 'arrive' ? 'Brake at the cones'
    : go ? 'All four on — send it!'
      : phase === 'service' ? `${left} wheel${left > 1 ? 's' : ''} to change`
        : change ? `${WHEELS[at].name} — ${action === 'unwind' ? 'old wheel off' : 'new wheel on'}`
          : phase === 'leave' || phase === 'done' ? 'Back in the race' : 'Stop, change four wheels, go';
  if (statusEl.textContent !== text) statusEl.textContent = text;
}

function say(title, sub) {
  toast.innerHTML = `${title}<small>${sub}</small>`;
  toast.classList.remove('is-on');
  void toast.offsetWidth;                 // restart the animation
  toast.classList.add('is-on');
}

// --- Game flow -------------------------------------------------------------------

// the stopwatch now runs from standstill to "go", so these times don't
// compare with the ones the first version of the game kept
const bestKey = () => `rc-pitstop-stop-${mode}`;
const seconds = ms => (ms / 1000).toFixed(2);
const metres = cm => Math.abs(cm) < 100 ? `${Math.round(Math.abs(cm))} cm` : `${(Math.abs(cm) / 100).toFixed(1)} m`;

function brake() {
  if (phase !== 'arrive' || car.braking || !car.seen) return;
  // the car has moved on since the last frame: count from this very moment
  const now = performance.now();
  car.y -= car.v * clamp((now - lastT) / 1000, 0, 0.05);
  lastT = Math.max(lastT, now);
  car.braking = true;
  car.stopY = car.y - car.v * car.v / (2 * BRAKES);
  skids = WHEELS.map(w => [w.x, car.y + w.y, car.y + w.y, w.w - 5]);
  hud();
}

function stopped() {
  car.y = car.stopY;
  car.v = 0;
  offCm = -car.y * CM;
  const off = Math.abs(offCm);
  if (off > TOO_FAR) {
    fail(offCm < 0 ? 'short' : 'long');
    return;
  }
  strain = clamp((off - SPOT_ON) / (WORST - SPOT_ON), 0, 1);
  phase = 'service';
  t0 = performance.now();
  const where = `${metres(offCm)} ${offCm < 0 ? 'short' : 'long'}`;
  if (off <= SPOT_ON) say('On the line!', 'The crew has it easy');
  else if (strain < 0.3) say('Good stop', where);
  else if (strain < 0.7) say('Off the mark', `${where} — less margin on the wheels`);
  else say('Way off!', `${where} — the crew has to stretch`);
  hud();
}

function openWheel(i) {
  if (phase !== 'service' || done[i]) return;
  phase = 'change';
  at = i;
  iris = 0;
  pick = -1;
  action = 'unwind';
  toast.classList.remove('is-on');
  seatWheel();
  hud();
}

function fire(pressed) {
  if (phase !== 'change' || iris < 1 || wheel.mode !== 'seated') return;
  if (pressed !== action) {
    fail('wrong');
    return;
  }
  const p = wheelPos();
  if (dist(p.x, p.y, outline.x, outline.y) > margin()) {
    fail('miss');
    return;
  }
  flashT = FLASH_S; flashX = p.x; flashY = p.y;
  if (action === 'unwind') {
    action = 'wind';
    wheel.mode = 'out';
    shiftHub();
  } else {
    done[at] = true;
    drag = null;
    phase = 'service';                    // back above, for the next one
  }
  hud();
}

function go() {
  if (phase !== 'service' || !allDone() || iris > 0) return;
  const ms = performance.now() - t0;
  phase = 'leave';
  clockEl.textContent = seconds(ms);
  car.ms = ms;
  car.spinUntil = time + 0.45;
  toast.classList.remove('is-on');
  skids.push(...[2, 3].map(i => [WHEELS[i].x, car.y + WHEELS[i].y, car.y + WHEELS[i].y, WHEELS[i].w - 5]));
  hud();
}

const MISTAKES = {
  short: ['🛑 Missed the box!', () => `You stopped ${metres(offCm)} short of the line`],
  long: ['🛑 Missed the box!', () => `You stopped ${metres(offCm)} past the line`],
  through: ['💨 Straight through!', () => 'The crew is still waiting for you to brake'],
  wrong: ['💥 Wrong gun!', () => action === 'unwind'
    ? 'You wound down on a wheel that had to come off'
    : 'You unwound the fresh wheel straight back off'],
  miss: ['💥 Cross-threaded!', () => `The gun slipped off the ${WHEELS[at].name.toLowerCase()}`]
};

function fail(kind) {
  const inBay = phase === 'change';
  phase = 'crash';
  endedAt = performance.now();
  cancelAnimationFrame(raf);
  draw();                                 // the ring turns red where it missed
  hud();
  const [title, why] = MISTAKES[kind];
  overlayTitle.textContent = title;
  overlaySub.textContent = why() + (inBay ? ` — ${seconds(endedAt - t0)} s in` : '') + ' · Tap to try again';
  overlay.hidden = false;
}

function verdict(ms) {
  if (ms < 17000) return 'Scuderia-grade crew!';
  if (ms < 23000) return 'Sharp work.';
  if (ms < 32000) return 'Tidy, but the leader is past.';
  return 'The crew finished the espresso first…';
}

function result() {
  phase = 'done';
  endedAt = performance.now();
  cancelAnimationFrame(raf);
  const best = Number(load(bestKey())) || Infinity;
  const newBest = car.ms < best;
  if (newBest) save(bestKey(), String(Math.round(car.ms)));
  draw();
  hud();
  overlayTitle.textContent = `🏁 ${seconds(car.ms)} s`;
  overlaySub.textContent = (newBest ? '★ New personal best!' : verdict(car.ms)) +
    ` · Stopped ${metres(offCm)} from the line · Tap for another stop`;
  overlay.hidden = false;
}

function reset() {
  cancelAnimationFrame(raf);
  phase = 'ready';
  car = null;
  done = WHEELS.map(() => false);
  crew = zoom = iris = strain = offCm = flashT = time = 0;
  skids = [];
  puffs = [];
  pick = -1;
  drag = null;
  outline = { x: W / 2, y: H - R - 26 };
  toast.classList.remove('is-on');
  draw();
  hud();
  clockEl.textContent = '0.00';
  const best = Number(load(bestKey())) || 0;
  overlayTitle.textContent = 'Pit Stop';
  overlaySub.textContent = `${mode === 'pro' ? 'Pro' : 'Amateur'} crew · ` +
    (best ? `Personal best: ${seconds(best)} s · ` : '') + 'Tap to bring the car in';
  overlay.hidden = false;
}

function frame(t) {
  const dt = clamp((t - lastT) / 1000, 0, 0.05);
  lastT = Math.max(lastT, t);
  step(dt);
  if (phase === 'crash' || phase === 'done') return;   // the last picture is drawn
  if (phase === 'arrive' && !car.seen) {
    const cam = camera();
    car.seen = car.y < cam.y + cam.along / 2 / cam.sc;
  }
  draw();
  hud();
  if (phase === 'service' || phase === 'change') clockEl.textContent = seconds(performance.now() - t0);
  raf = requestAnimationFrame(frame);
}

function start() {
  if (performance.now() - endedAt < LOCKOUT) return;   // let the last screen be read
  reset();
  const cam = camera(), v = SPEED * (1 + (Math.random() * 2 - 1) * VARY);
  car = { y: cam.y + cam.along / 2 / cam.sc + v * HEAD_START, v, v0: v, roll: 0, braking: false, stopY: 0, seen: false };
  phase = 'arrive';
  overlay.hidden = true;
  lastT = performance.now();
  hud();
  raf = requestAnimationFrame(frame);
}

// A new size only rescales the picture: turning the phone, or the browser
// hiding its address bar, must not cost you the stop.
function resize() {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(rect.width), h = Math.round(rect.height);
  if (!w || !h) return;
  const kx = W ? w / W : 1, ky = H ? h / H : 1;
  W = w;
  H = h;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  R = clamp(Math.min(W, H) * 0.17, 48, 78);
  if (phase === 'ready') { reset(); return; }
  outline.x *= kx;
  outline.y *= ky;
  if (wheel) {
    wheel.x *= kx;
    wheel.y *= ky;
    for (const key of ['x', 'fx', 'tx']) hub[key] *= kx;
    for (const key of ['y', 'fy', 'ty']) hub[key] *= ky;
  }
  drag = null;
  draw();
}

function setMode(m) {
  mode = m;
  save(MODE_KEY, m);
  modeSeg.dataset.active = m === 'pro' ? '1' : '0';
  modeBtns.forEach(b => {
    const on = b.dataset.mode === m;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-pressed', String(on));
  });
  reset();   // switching difficulty mid-run voids the stop
}

// --- Input -----------------------------------------------------------------------

// Above: a tap brakes, then picks the nearest wheel. In the wheel view: grab
// the ring (a generous grab zone) and drag it; pointer capture keeps the
// drag alive when the finger strays off the canvas
canvas.addEventListener('pointerdown', e => {
  e.preventDefault();
  const x = e.offsetX, y = e.offsetY;
  if (phase === 'arrive') brake();
  else if (phase === 'service') {
    const far = WHEELS.map((w, i) => { const p = wheelOnScreen(i); return dist(x, y, p.x, p.y); });
    const i = far.indexOf(Math.min(...far));
    if (far[i] < Math.max(44, 62 * camera().sc)) openWheel(i);
  } else if (phase === 'change' && dist(x, y, outline.x, outline.y) <= R * 1.5) {
    drag = { id: e.pointerId, dx: outline.x - x, dy: outline.y - y };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* stale pointer */ }
  }
});
canvas.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  outline.x = clamp(e.offsetX + drag.dx, 12, W - 12);
  outline.y = clamp(e.offsetY + drag.dy, 12, H - 12);
});
['pointerup', 'pointercancel'].forEach(ev =>
  canvas.addEventListener(ev, () => { drag = null; }));

// the one big button: start, brake, go
function mainAction() {
  if (phase === 'arrive') brake();
  else if (phase === 'service') go();
  else if (phase !== 'leave' && phase !== 'change') start();
}

// two guns — pressing the right one for the moment is part of the job
function bind(btn, does) {
  btn.addEventListener('pointerdown', e => {
    e.preventDefault();
    does();
  });
  btn.addEventListener('contextmenu', e => e.preventDefault());
}
canvas.addEventListener('contextmenu', e => e.preventDefault());
bind(mainBtn, mainAction);
bind(gunUnwind, () => phase === 'crash' ? start() : fire('unwind'));
bind(gunWind, () => phase === 'crash' ? start() : fire('wind'));
bind(overlay, start);

modeBtns.forEach(b => b.addEventListener('click', () => {
  if (b.dataset.mode !== mode) setMode(b.dataset.mode);
}));

// move the keyboard's choice to the nearest unfinished wheel that way
function movePick(dx, dy) {
  const todo = WHEELS.map((w, i) => i).filter(i => !done[i]);
  if (!todo.length) return;
  if (pick < 0) { pick = todo[0]; return; }
  const from = wheelOnScreen(pick);
  let best = Infinity, next = pick;
  for (const i of todo) {
    const p = wheelOnScreen(i), ahead = (p.x - from.x) * dx + (p.y - from.y) * dy;
    const d = dist(p.x, p.y, from.x, from.y);
    if (i !== pick && ahead > 5 && d < best) { best = d; next = i; }
  }
  pick = next;
}

// keyboard: space/enter starts, brakes, opens the chosen wheel and sends the
// car off; arrows choose a wheel or nudge the ring (shift for fine moves);
// Z unwinds, X winds
window.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === ' ' || e.key === 'Enter') {
    if (e.target.closest?.('a, .seg')) return;         // they have their own use for it
    e.preventDefault();
    if (e.repeat) return;
    if (phase === 'service' && !allDone()) {
      if (pick < 0) movePick(0, 0); else openWheel(pick);
    } else mainAction();
    return;
  }
  const key = e.key.toLowerCase();
  if (key === 'z' || key === 'x') {
    if (!e.repeat) fire(key === 'z' ? 'unwind' : 'wind');
    return;
  }
  const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!dir || (phase !== 'change' && phase !== 'service')) return;
  e.preventDefault();
  if (phase === 'service') { movePick(...dir); return; }
  const px = e.shiftKey ? 2 : 8;
  outline.x = clamp(outline.x + dir[0] * px, 12, W - 12);
  outline.y = clamp(outline.y + dir[1] * px, 12, H - 12);
});

window.addEventListener('resize', resize);
document.fonts?.ready.then(() => { if (phase === 'ready') draw(); });

initShell('more');
resize();
setMode(mode);   // paints the saved difficulty onto the toggle
