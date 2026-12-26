/* Lights Out: the starting grid from the cockpit of the red car.
   Everything outside stands in metres — x across, y up, z ahead of our slot —
   and is projected from the driver's eye, `cam` metres up the road. */

import {
  TAU, INK, CREAM, YELLOW, RED, RED_DARK, RED_LIGHT, STEEL, GOLD, IRON, ASPHALT, SKIN, HELMET, FONT, disc, box, line
} from './paint.js';

const EYE = 1.5;          // height of the driver's eye, a little generous
const HALF = 7;           // half the width of the track
const GANTRY = 22;        // how far up the road the lights hang
const LINE = 20.4;        // the start line
const FAR = 75;           // how far the stands are drawn

const COATS = ['#2f5d8a', '#a5352a', '#8a7a4c', '#e6dfc9', '#3c6b98', '#4a4438', '#5b7c3a'];
const hash = n => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };

export function makeView(W, H, cam) {
  const f = 0.8 * H, hy = 0.55 * H;
  return {
    W, H, f, hy, cam,
    k: z => f / Math.max(0.6, z - cam),                       // px per metre at z
    p(x, y, z) { const k = this.k(z); return [W / 2 + x * k, hy + (EYE - y) * k]; }
  };
}

const quad = (ctx, pts, fill) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.fill();
};
// a flat strip on the ground, or (from y0 to y1) standing along the road
const floor = (ctx, v, x0, x1, z0, z1, fill) =>
  quad(ctx, [v.p(x0, 0, z0), v.p(x1, 0, z0), v.p(x1, 0, z1), v.p(x0, 0, z1)], fill);
const wall = (ctx, v, x, y0, y1, z0, z1, fill, x2 = x) =>
  quad(ctx, [v.p(x, y0, z0), v.p(x2, y1, z0), v.p(x2, y1, z1), v.p(x, y0, z1)], fill);

// calls draw(z0, z1, n) for each step of the road in sight, far ones first
function alongRoad(v, every, far, draw) {
  const near = v.cam + 0.7;
  for (let n = Math.floor((v.cam + far) / every); (n + 1) * every > near; n--) {
    draw(Math.max(near, n * every), (n + 1) * every, n);
  }
}

// --- Around the track ------------------------------------------------------------

function drawSky(ctx, v) {
  const { W, H, hy } = v, s = H / 440;
  for (let i = 0; i < 40; i++) {               // thin flat strips: far cheaper than a gradient
    ctx.fillStyle = `rgb(${127 + i * 1.5 | 0},${176 + i | 0},${210 + i * 0.45 | 0})`;
    ctx.fillRect(0, Math.floor(hy * i / 40), W, Math.ceil(hy / 40) + 1);
  }
  ctx.fillStyle = '#eef3f2';
  for (const [x, y, k] of [[-150, 0.68, 0.9], [90, 0.76, 0.7], [250, 0.5, 1.1], [-330, 0.55, 1]]) {
    ctx.beginPath();
    for (const [cx, r] of [[-22, 11], [-3, 18], [20, 13]]) {
      const px = W / 2 + (x + cx * k) * s;
      ctx.moveTo(px + r * k * s, hy * y);
      ctx.arc(px, hy * y, r * k * s, 0, Math.PI, true);
    }
    ctx.fill();
  }
  for (let n = -20; n <= 20; n++) {            // woods on the horizon
    const x = W / 2 + n * 26 * s, r = (11 + 7 * hash(n + 40)) * s;
    disc(ctx, x, hy, r, '#48662f');
    disc(ctx, x - r * 0.2, hy - r * 0.2, r * 0.7, '#5b7c3a');
  }
  ctx.fillStyle = '#6f8a3d';
  ctx.fillRect(0, hy, W, H - hy);
}

function drawTrack(ctx, v) {
  const near = v.cam + 0.7, far = v.cam + 400;
  floor(ctx, v, -HALF - 6, -HALF, near, far, '#a39b86');       // pit apron
  floor(ctx, v, -HALF, HALF, near, far, ASPHALT);
  alongRoad(v, 2, 60, (a, b, n) => {
    const c = n & 1 ? CREAM : RED;
    floor(ctx, v, -HALF - 0.55, -HALF, a, b, c);
    floor(ctx, v, HALF, HALF + 0.55, a, b, c);
    for (let i = 0; i < 3; i++) {
      const [x, y] = v.p(hash(n * 3 + i) * 12 - 6, 0, a + hash(n * 7 + i) * 1.5);
      disc(ctx, x, y, v.k(a) * 0.035, 'rgba(20,17,11,0.18)');
    }
  });
  for (const x of [-2.6, 2.6]) floor(ctx, v, x - 0.75, x + 0.75, near, LINE, 'rgba(20,17,11,0.07)');   // rubber
  for (let i = 0; i < 28; i++) {               // chequered start line
    const w = HALF / 14, x = -HALF + i * w;
    if (LINE > near) floor(ctx, v, x, x + w, LINE, LINE + 0.6, i & 1 ? INK : CREAM);
    if (LINE > near) floor(ctx, v, x, x + w, LINE + 0.6, LINE + 1.2, i & 1 ? CREAM : INK);
  }
}

function slot(ctx, v, x, z) {                  // painted grid slot, open at the back
  const paint = 'rgba(243,238,221,0.85)', near = v.cam + 0.7;
  if (z + 2.6 < near) return;
  floor(ctx, v, x - 1.25, x + 1.25, Math.max(near, z + 2.4), z + 2.6, paint);
  for (const s of [-1.25, 1.13]) floor(ctx, v, x + s, x + s + 0.12, Math.max(near, z + 1), z + 2.6, paint);
}

// someone standing by the track, feet at x, z
function bystander(ctx, v, x, z, coat) {
  if (z - v.cam < 1.6) return;
  const [px, py] = v.p(x, 0, z), k = v.k(z);
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(k, k);
  box(ctx, -0.2, -0.8, 0.17, 0.8, 0.05, '#38332a');
  box(ctx, 0.03, -0.8, 0.17, 0.8, 0.05, '#38332a');
  box(ctx, -0.27, -1.45, 0.54, 0.75, 0.16, coat);
  disc(ctx, 0, -1.6, 0.16, SKIN);
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.arc(0, -1.64, 0.175, Math.PI, TAU);
  ctx.fill();
  box(ctx, -0.04, -1.68, 0.29, 0.06, 0.03, CREAM);
  ctx.restore();
}

// left: the pits, with the striped awnings
function drawPits(ctx, v) {
  const x = -HALF - 6, near = v.cam + 0.7, far = v.cam + FAR;
  wall(ctx, v, x, 0, 3.4, near, far, '#38332a');
  alongRoad(v, 7, FAR, (a, b, n) => {
    wall(ctx, v, x, 0, 3.4, a, Math.min(b, a + 0.7), '#a39b86');
    if (hash(n) > 0.4) wall(ctx, v, x, 0, 1.7, a + 2, a + 4.4, INK);             // tyres stacked inside
  });
  wall(ctx, v, x, 0, 1.05, near, far, '#7d5a34');              // counter
  wall(ctx, v, x, 1.05, 1.2, near, far, '#a98233');
  wall(ctx, v, x, 3.4, 6.6, near, far, '#e6dfc9');             // upper floor
  wall(ctx, v, x, 6.6, 7, near, far, '#a39b86');
  alongRoad(v, 3.5, FAR, (a, b) => { if (b - a > 3) wall(ctx, v, x, 5.2, 6.1, a + 1, a + 2.4, '#6b7f8a'); });
  alongRoad(v, 1.4, FAR, (a, b, n) => {
    const c = n & 1 ? CREAM : RED;
    wall(ctx, v, x + 1.9, 3, 4.5, a, b, c, x);
    wall(ctx, v, x + 1.9, 2.65, 3, a, b, n & 1 ? '#d8d2bd' : RED_DARK);
  });
  alongRoad(v, 4.2, 48, (a, b, n) => {
    if (hash(n + 9) > 0.3) bystander(ctx, v, x + 3 + hash(n) * 1.4, n * 4.2 + 2, COATS[n & 1 ? 0 : 1]);
  });
}

// right: the grandstand
function drawStand(ctx, v) {
  const x = HALF + 5, near = v.cam + 0.7, far = v.cam + FAR;
  wall(ctx, v, x + 7, 0, 8.4, near, far, '#4a4438');           // back wall
  for (let row = 5; row >= 0; row--) {
    const rx = x + row * 1.1, ry = 0.7 + row * 0.85;
    wall(ctx, v, rx, 0, ry, near, far, row & 1 ? '#7a705a' : '#6d6450');
    alongRoad(v, 1.05, FAR, (a, b, n) => {
      const z = n * 1.05 + 0.5, h = hash(n * 13 + row * 57);
      if (z - v.cam < 2 || h < 0.12) return;                   // a few empty seats
      const k = v.k(z), [px, py] = v.p(rx + 0.4, ry, z);
      if (px - k > v.W) return;
      ctx.fillStyle = COATS[Math.floor(h * 97) % COATS.length];
      ctx.fillRect(px - 0.27 * k, py - 0.62 * k, 0.54 * k, 0.7 * k);
      if (z - v.cam > 48) return;                              // just dabs of colour by now
      disc(ctx, px, py - 0.76 * k, 0.2 * k, SKIN);
      ctx.fillStyle = h > 0.6 ? '#7d5a34' : CREAM;
      ctx.fillRect(px - 0.2 * k, py - 1 * k, 0.4 * k, 0.2 * k);
    });
  }
  wall(ctx, v, x, 0, 0.9, near, far, CREAM);                   // front fence
  alongRoad(v, 4, FAR, (a, b, n) => { if (n & 1) wall(ctx, v, x, 0, 0.9, a, b, '#2f5d8a'); });
  alongRoad(v, 10, FAR, a => wall(ctx, v, x + 0.4, 0, 8, a, a + 0.3, IRON));
  wall(ctx, v, x - 0.6, 8, 8.4, near, far, '#38332a', x + 7);  // roof, from below, and its edge
  alongRoad(v, 1.4, FAR, (a, b, n) => wall(ctx, v, x - 0.6, 7.7, 8.7, a, b, n & 1 ? CREAM : RED));
  alongRoad(v, 14, FAR, (a, b, n) => {
    const z = n * 14 + 6;
    if (z - v.cam < 3) return;
    const k = v.k(z), [px, py] = v.p(x - 0.6, 8.7, z);
    line(ctx, [[px, py], [px, py - 2.6 * k]], Math.max(1, 0.1 * k), STEEL);
    quad(ctx, [[px, py - 2.6 * k], [px + 1.8 * k, py - 2.1 * k], [px, py - 1.6 * k]], n & 1 ? YELLOW : RED);
  });
}

// All that keeps still while we wait on the grid.
export function drawSetting(ctx, v, slots) {
  drawSky(ctx, v);
  drawTrack(ctx, v);
  for (const [x, z] of slots) slot(ctx, v, x, z);
  drawStand(ctx, v);
  drawPits(ctx, v);
}

// --- The lights --------------------------------------------------------------------

const TOWER = 9.8, TOP = -14.2, BRIDGE = -9.6;   // from the ground, up is minus
const LAMPS = [0, 1, 2, 3, 4].flatMap(i => [-11.75, -8.9].map(y => ({ col: i, x: (i - 2) * 3.3, y })));

const ring = (ctx, x, y, r, from, to, width, color) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, from * Math.PI, to * Math.PI);
  ctx.stroke();
};
const hood = (ctx, x, y) => ring(ctx, x, y, 1.24, 1.03, 1.97, 0.26, '#4a4438');

// everything but the light itself, in metres from the foot of the gantry
function paintGantry(ctx) {
  ctx.strokeStyle = '#6f695b';
  ctx.lineWidth = 0.1;
  ctx.beginPath();
  const strut = (x0, y0, x1, y1) => { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); };
  for (const s of [-TOWER, TOWER]) {
    for (let y = 0; y > TOP + 1; y -= 1.4) {
      strut(s - 0.4, y, s + 0.4, y - 1.4);
      strut(s + 0.4, y, s - 0.4, y - 1.4);
    }
  }
  for (let x = -TOWER; x < TOWER - 0.5; x += 0.98) {
    strut(x, BRIDGE - 1.5, x + 0.98, BRIDGE + 0.1);
    strut(x, BRIDGE + 0.1, x + 0.98, BRIDGE - 1.5);
  }
  ctx.stroke();
  for (const y of [BRIDGE - 1.5, BRIDGE + 0.1]) line(ctx, [[-TOWER, y], [TOWER, y]], 0.2, '#4a4438');
  for (const s of [-TOWER, TOWER]) {
    for (const d of [-0.45, 0.45]) line(ctx, [[s + d, 0], [s + d, TOP]], 0.2, '#4a4438');
    box(ctx, s - 0.9, -0.5, 1.8, 0.5, 0.1, '#a39b86');
    line(ctx, [[s, TOP], [s, TOP - 1]], 0.14, STEEL);
    disc(ctx, s, TOP - 1.1, 0.24, GOLD);
  }
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 3.3;
    box(ctx, x - 1.33, -13.05, 2.9, 5.75, 0.3, 'rgba(20,17,11,0.25)');
    box(ctx, x - 1.45, -13.2, 2.9, 5.75, 0.35, INK);
    box(ctx, x - 1.45, -13.2, 0.3, 5.75, 0.15, '#38342a');
  }
  for (const { x, y } of LAMPS) {
    disc(ctx, x, y, 1.14, '#38160f');
    ring(ctx, x, y, 0.82, 1.08, 1.5, 0.17, 'rgba(243,238,221,0.22)');
    hood(ctx, x, y);
  }
}

function atGantry(ctx, v, paint) {
  if (GANTRY - v.cam < 3.2) return;            // already overhead
  const k = v.k(GANTRY), [cx, ground] = v.p(0, 0, GANTRY);
  ctx.save();
  ctx.translate(cx, ground);
  ctx.scale(k, k);
  paint();
  ctx.restore();
}

// lights up the columns from..to over a gantry already drawn
export function drawLights(ctx, v, from, to) {
  atGantry(ctx, v, () => {
    for (const { col, x, y } of LAMPS) {
      if (col < from || col >= to) continue;
      disc(ctx, x, y, 1.75, 'rgba(255,74,48,0.22)');           // flat halo, like the poster suns
      disc(ctx, x, y, 1.4, 'rgba(255,74,48,0.4)');
      disc(ctx, x, y, 1.14, '#ff4a30');
      disc(ctx, x, y, 0.72, '#ff8a63');
      ring(ctx, x, y, 0.82, 1.08, 1.5, 0.17, '#ffd9c7');
      hood(ctx, x, y);
    }
  });
}

export function drawGantry(ctx, v, lit) {
  atGantry(ctx, v, () => paintGantry(ctx));
  drawLights(ctx, v, 0, lit);
}

// --- The other cars ------------------------------------------------------------------

export const PAINTS = [
  ['#2f6b45', '#1f4a30', '#5d9a72'],           // British green
  ['#2f5da0', '#1f4074', '#6b92c9'],           // French blue
  ['#b9b8b0', '#8a8981', '#e6e5de'],           // German silver
  ['#d9a92e', '#a37c1b', '#efcf72'],           // Belgian yellow
  ['#2f6b45', '#1f4a30', '#5d9a72'],
  ['#2f5da0', '#1f4074', '#6b92c9']
];

// seen from behind; car: { x, z, num, paint, roll, shake }
export function drawRival(ctx, v, car) {
  const dz = car.z - v.cam;
  if (dz < 1.6 || dz > 140) return;
  const k = v.k(car.z), [px, py] = v.p(car.x, 0, car.z), [main, dark, light] = car.paint;
  if (px < -1.2 * k || px > v.W + 1.2 * k) return;
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(k / 100, k / 100);                 // centimetres from here on
  ctx.lineCap = 'round';
  ctx.fillStyle = 'rgba(20,17,11,0.32)';
  ctx.beginPath();
  ctx.ellipse(6, 0, 100, 9, 0, 0, TAU);
  ctx.fill();
  for (const s of [-1, 1]) box(ctx, s * 66 - 9, -58, 18, 50, 6, '#2b271e');     // front wheels, beyond
  line(ctx, [[-60, -33], [60, -33]], 7, IRON);
  line(ctx, [[-58, -46], [58, -46]], 3.5, '#3b372d');
  for (const s of [-1, 1]) {
    const x = s * 74;
    box(ctx, x - 14, -68, 28, 68, 9, INK);
    ctx.fillStyle = '#4a463c';
    for (let t = ((car.roll % 9) + 9) % 9; t < 60; t += 9) ctx.fillRect(x - 11, -64 + t, 22, 2.2);
    ctx.fillStyle = 'rgba(243,238,221,0.16)';
    ctx.fillRect(x - 11, -58, 3, 44);
  }
  ctx.translate(0, car.shake || 0);
  box(ctx, -21, -98, 42, 34, 13, CREAM);       // driver
  disc(ctx, 0, -106, 13.5, car.paint === PAINTS[3] ? '#a5352a' : HELMET);
  box(ctx, -13.5, -107, 27, 4, 2, INK);
  ctx.fillStyle = main;                        // headrest, then the round tail
  ctx.beginPath();
  ctx.ellipse(0, -70, 17, 20, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -46, 36, 31, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.ellipse(0, -46, 36, 31, 0, 0.1, Math.PI - 0.1);
  ctx.ellipse(0, -46, 35, 12, 0, Math.PI - 0.1, 0.1, true);
  ctx.fill();
  line(ctx, [[-24, -62], [-14, -70]], 4, light);
  line(ctx, [[-10, -82], [-4, -87]], 3.5, light);
  disc(ctx, 0, -50, 14, CREAM);
  ctx.fillStyle = INK;
  ctx.font = `800 19px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(car.num, 0, -49);
  disc(ctx, -41, -40, 5.5, STEEL);             // exhaust
  disc(ctx, -41, -40, 3.4, INK);
  ctx.restore();
}

export function drawPuffs(ctx, v, puffs) {
  for (const p of puffs) {
    const near = Math.min(1, (p.z - v.cam - 2.5) / 4);         // thins out as we drive into it
    if (near <= 0) continue;
    const k = v.k(p.z), [x, y] = v.p(p.x, p.r * 0.7, p.z);
    disc(ctx, x, y, p.r * k, `rgba(236,230,214,${(0.38 * p.life * near).toFixed(3)})`);
  }
}

// --- Our own car ----------------------------------------------------------------------

const BONNET = new Path2D('M-96 0C-93 -52 -64 -94 -36 -117C-25 -125 25 -125 36 -117C64 -94 93 -52 96 0z');
const SHADE = new Path2D('M36 -117C64 -94 93 -52 96 0H66C62 -48 46 -88 25 -122C30 -121 33 -119.5 36 -117z');
const GLINT = new Path2D('M-34 -110C-58 -88 -78 -56 -84 -24L-75 -24C-69 -54 -50 -86 -28 -107z');
const STRAP = new Path2D('M-73 -76C-50 -86 50 -86 73 -76L78 -69C52 -79 -52 -79 -78 -69z');
const COWL = new Path2D('M-124 4C-114 -36 -66 -48 0 -48C66 -48 114 -36 124 4z');
const DASH = new Path2D('M-110 4C-100 -27 -58 -38 0 -38C58 -38 100 -27 110 4z');

function dial(ctx, x, y, r, turn) {            // turn: needle, 0..1
  disc(ctx, x, y, r + 2, STEEL);
  disc(ctx, x, y, r, INK);
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * (0.75 + 1.5 * i / 8), c = Math.cos(a), s = Math.sin(a);
    line(ctx, [[x + c * r * 0.72, y + s * r * 0.72], [x + c * r * 0.9, y + s * r * 0.9]], r * 0.09, i > 6 ? '#ff4a30' : CREAM);
  }
  const a = Math.PI * (0.75 + 1.5 * turn);
  line(ctx, [[x, y], [x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75]], r * 0.13, '#ff4a30');
  disc(ctx, x, y, r * 0.14, STEEL);
}

// revs and speed 0..1, roll moves the tread, jx/jy shake the car
export function drawCockpit(ctx, W, H, { revs, speed, roll, jx, jy }) {
  const s = H / 440;
  ctx.save();
  ctx.translate(W / 2 + jx * s, H + jy * s);
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  for (const d of [-1, 1]) {
    line(ctx, [[d * 40, -92], [d * 112, -84]], 4, '#3b372d');
    line(ctx, [[d * 56, -70], [d * 112, -78]], 4, '#3b372d');
    line(ctx, [[d * 48, -84], [d * 112, -92]], 2.5, STEEL);
    const x = d * 122;                         // front wheel, from behind
    box(ctx, x - 14, -112, 36, 68, 11, 'rgba(20,17,11,0.3)');
    box(ctx, d * 104 - 5, -92, 10, 26, 3, IRON);
    box(ctx, x - 18, -120, 36, 70, 11, INK);
    ctx.fillStyle = '#4a463c';
    for (let t = ((roll % 8) + 8) % 8; t < 60; t += 8) ctx.fillRect(x - 14, -115 + t, 28, 2);
    ctx.fillStyle = 'rgba(243,238,221,0.16)';
    ctx.fillRect(x - 14, -110, 4, 48);
  }
  ctx.fillStyle = RED;
  ctx.fill(BONNET);
  ctx.fillStyle = RED_DARK;
  ctx.fill(SHADE);
  ctx.fillStyle = RED_LIGHT;
  ctx.fill(GLINT);
  line(ctx, [[0, -122], [0, -50]], 1.2, RED_DARK);
  for (const d of [-1, 1]) {
    for (let i = 0; i < 4; i++) line(ctx, [[d * (34 + i * 3), -66 + i * 5], [d * (50 + i * 3.4), -63 + i * 5]], 2, d > 0 ? '#6d170c' : RED_DARK);
  }
  ctx.save();                                  // the number, lying on the bonnet
  ctx.translate(0, -99);
  ctx.scale(1, 0.52);
  disc(ctx, 0, 0, 20, CREAM);
  ctx.fillStyle = INK;
  ctx.font = `800 28px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('7', 0, 1);
  ctx.restore();
  ctx.fillStyle = '#7d5a34';
  ctx.fill(STRAP);
  box(ctx, -6, -85, 12, 8, 2, GOLD);

  ctx.fillStyle = 'rgba(214,232,238,0.2)';     // aero screen
  ctx.strokeStyle = STEEL;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-88, -24);
  ctx.bezierCurveTo(-80, -66, -40, -76, 0, -76);
  ctx.bezierCurveTo(40, -76, 80, -66, 88, -24);
  ctx.fill();
  ctx.stroke();
  line(ctx, [[-62, -42], [-46, -62]], 3, 'rgba(255,255,255,0.45)');

  for (const d of [-1, 1]) {                   // mirrors
    line(ctx, [[d * 98, -26], [d * 112, -46]], 3, STEEL);
    disc(ctx, d * 116, -52, 13, STEEL);
    disc(ctx, d * 116, -52, 10.5, '#a9cbe0');
    ctx.fillStyle = ASPHALT;
    ctx.beginPath();
    ctx.arc(d * 116, -52, 10.5, 0.1, Math.PI - 0.1);
    ctx.fill();
  }
  ctx.fillStyle = '#5a3d22';                   // padded rim, dashboard
  ctx.fill(COWL);
  ctx.fillStyle = '#26221a';
  ctx.fill(DASH);
  dial(ctx, 0, -16, 16, revs);
  dial(ctx, -36, -11, 9, 0.55);
  dial(ctx, 36, -11, 9, speed);

  ctx.strokeStyle = '#5a3d22';                 // steering wheel
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.ellipse(0, 22, 84, 74, 0, Math.PI, TAU);
  ctx.stroke();
  ctx.strokeStyle = '#a9713d';
  ctx.lineWidth = 6;
  ctx.stroke();
  for (const d of [-1, 1]) {                   // gloves and sleeves
    line(ctx, [[d * 86, -14], [d * 128, 14]], 30, '#e6dfc9');
    line(ctx, [[d * 84, -16], [d * 92, -10]], 30, '#7d5a34');
    box(ctx, d * 74 - 14, -37, 28, 30, 11, '#a9713d');
    for (let i = 0; i < 3; i++) line(ctx, [[d * 63, -30 + i * 8], [d * 76, -32 + i * 8]], 1.6, '#7d5a34');
  }
  ctx.restore();
}
