/* Pit Stop: the box seen from above.
   World units: the car points up and is 230 long. y = 0 is the stop line, y
   grows towards the tail; x = 0 is the middle of the box, garages on the right. */

import {
  TAU, INK, CREAM, YELLOW, RED, RED_DARK, RED_LIGHT, STEEL, GOLD, IRON, ASPHALT, SKIN, HELMET,
  WORN, FONT, disc, rounded, box, line
} from './paint.js';

export const CAR_LEN = 230;
export const WHEELS = [
  { name: 'Front left', x: -46, y: 48, w: 18, h: 46 },
  { name: 'Front right', x: 46, y: 48, w: 18, h: 46 },
  { name: 'Rear left', x: -46, y: 184, w: 22, h: 50 },
  { name: 'Rear right', x: 46, y: 184, w: 22, h: 50 }
];

// --- The pit lane ------------------------------------------------------------

// worn asphalt, the same every time
const SPECKS = Array.from({ length: 90 }, (_, i) => {
  const r = n => { const v = Math.sin((i + 1) * n) * 43758.5; return v - Math.floor(v); };
  return [r(12.9) * 290 - 145, r(78.2) * 1000 - 330, 1 + r(37.7) * 2.2, r(5.3) > 0.5];
});

// see: the visible slice { x0, x1, y0, y1 }. brakeAt: where to brake.
export function drawLane(ctx, see, brakeAt) {
  const { x0, x1, y0, y1 } = see, h = y1 - y0;
  ctx.fillStyle = ASPHALT;
  ctx.fillRect(x0, y0, x1 - x0, h);
  for (const [x, y, r, dark] of SPECKS) disc(ctx, x, y, r, dark ? 'rgba(20,17,11,0.13)' : 'rgba(243,238,221,0.1)');
  for (const [x, y, r] of [[8, 150, 26], [-14, 176, 15], [20, 60, 12]]) disc(ctx, x, y, r, 'rgba(20,17,11,0.09)');

  // straw bales and grass on the track side
  ctx.fillStyle = '#6f8a3d';
  ctx.fillRect(x0, y0, Math.max(0, -172 - x0), h);
  for (let y = Math.floor(y0 / 44) * 44; y < y1; y += 44) {
    box(ctx, -178, y + 3, 24, 42, 3, 'rgba(20,17,11,0.25)');
    box(ctx, -182, y, 24, 41, 3, '#d3ab4f');
    ctx.fillStyle = '#a98233';
    ctx.fillRect(-182, y + 11, 24, 2);
    ctx.fillRect(-182, y + 28, 24, 2);
  }

  // concrete apron, pit counter and striped awnings on the other
  ctx.fillStyle = '#a39b86';
  ctx.fillRect(152, y0, Math.max(0, x1 - 152), h);
  ctx.fillStyle = 'rgba(20,17,11,0.25)';
  ctx.fillRect(152, y0, 1.5, h);
  ctx.fillRect(194, y0, 9, h);
  ctx.fillStyle = '#7d5a34';
  ctx.fillRect(200, y0, 14, h);
  for (let n = Math.floor(y0 / 24); n * 24 < y1; n++) {
    ctx.fillStyle = n & 1 ? CREAM : RED;
    ctx.fillRect(218, n * 24, Math.max(0, x1 - 218), 24);
    ctx.beginPath();
    ctx.arc(218, n * 24 + 12, 12, 0, TAU);
    ctx.fill();
  }

  // the box, with the line to stop on
  ctx.strokeStyle = 'rgba(243,238,221,0.75)';
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 10]);
  ctx.beginPath();
  ctx.moveTo(-90, 6); ctx.lineTo(-90, 258); ctx.lineTo(90, 258); ctx.lineTo(90, 6);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = YELLOW;
  ctx.fillRect(-104, -4, 208, 8);
  ctx.fillStyle = 'rgba(242,194,48,0.8)';
  ctx.font = `800 30px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('STOP', 0, -14);

  ctx.fillStyle = '#ef7a2d';
  for (let x = -100; x < 100; x += 20) ctx.fillRect(x + 4, brakeAt - 2, 12, 4);
  for (const x of [-112, 112]) {
    box(ctx, x - 9, brakeAt - 9, 18, 18, 3, '#b8481a');
    disc(ctx, x, brakeAt, 7, '#ef7a2d');
    disc(ctx, x, brakeAt, 4.4, CREAM);
    disc(ctx, x, brakeAt, 2.4, '#ef7a2d');
  }
}

// rubber left on the ground: [x, from y, to y, width]
export function drawSkids(ctx, skids) {
  ctx.fillStyle = 'rgba(20,17,11,0.32)';
  for (const [x, a, b, w] of skids) ctx.fillRect(x - w / 2, Math.min(a, b), w, Math.abs(b - a));
}

export function drawSmoke(ctx, puffs) {
  for (const p of puffs) disc(ctx, p.x, p.y, p.r, `rgba(236,230,214,${(0.5 * p.life).toFixed(3)})`);
}

// --- The car -----------------------------------------------------------------

const BODY = new Path2D('M0 1C8 1 13 6 15 18C18 46 21 76 23 108C24 140 22 166 17 192C13 213 6 229 0 229C-6 229 -13 213 -17 192C-22 166 -24 140 -23 108C-21 76 -18 46 -15 18C-13 6 -8 1 0 1z');
const FLANK = new Path2D('M15 18C18 46 21 76 23 108C24 140 22 166 17 192C13 213 6 229 0 229C5 214 11 196 13 170C16 140 16 100 13 70C12 46 11 26 9 8C12 9 14 12 15 18z');
const SHINE = new Path2D('M-9 14C-13 40 -16 70 -17 98L-12 98C-11 70 -9 40 -6 14z');
const TAIL = new Path2D('M-9 146C-9 170 -5 200 0 218C5 200 9 170 9 146z');
const COCKPIT = new Path2D('M-15 116C-15 106 15 106 15 116C17 132 14 146 8 149H-8C-14 146 -17 132 -15 116z');

// wheel seen from above. state: 'old' | 'none' | 'new'; roll moves the tread
function drawWheelTop(ctx, w, state, roll) {
  const s = Math.sign(w.x), { x, y } = w, hw = w.w / 2, hh = w.h / 2;
  if (state === 'none') {
    disc(ctx, x - s * 6, y, 9, IRON);     // bare brake drum
    return;
  }
  box(ctx, x + s * hw - 3, y - 4, 6, 8, 2, GOLD);       // knock-off nut
  box(ctx, x - hw, y - hh, w.w, w.h, 6, state === 'new' ? INK : '#3a352b');
  ctx.save();
  rounded(ctx, x - hw, y - hh, w.w, w.h, 6);
  ctx.clip();
  ctx.fillStyle = state === 'new' ? '#4a463c' : '#575044';
  for (let t = ((roll % 7) + 7) % 7 - 7; t < w.h; t += 7) ctx.fillRect(x - hw, y - hh + t, w.w, 1.6);
  if (state === 'old') {                       // worn down to the canvas
    ctx.fillStyle = WORN;
    ctx.fillRect(x - 2.5, y - hh, 5, w.h);
  } else {
    ctx.fillStyle = INK;
    ctx.fillRect(x - 1, y - hh, 2, w.h);
  }
  ctx.restore();
}

// car: { y, roll, up (0..1, on the jacks), wheels: [state x 4] }
export function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(0, car.y);
  ctx.lineCap = 'round';

  const lift = 5 + 5 * car.up;
  ctx.save();
  ctx.translate(lift, lift);
  ctx.fillStyle = 'rgba(20,17,11,0.3)';
  ctx.fill(BODY);
  for (const [i, w] of WHEELS.entries()) {
    if (car.wheels[i] !== 'none') box(ctx, w.x - w.w / 2, w.y - w.h / 2, w.w, w.h, 6, 'rgba(20,17,11,0.3)');
  }
  ctx.restore();

  for (const s of [-1, 1]) {                   // wishbones and drive shafts
    line(ctx, [[s * 14, 36], [s * 40, 47], [s * 16, 60]], 3, '#3b372d');
    line(ctx, [[s * 18, 168], [s * 40, 183], [s * 14, 196]], 3, '#3b372d');
    line(ctx, [[0, 184], [s * 42, 184]], 5, IRON);
  }
  WHEELS.forEach((w, i) => drawWheelTop(ctx, w, car.wheels[i], car.roll));

  line(ctx, [[-20, 74], [-27, 84], [-28, 150], [-26, 216]], 5, '#6b6353');    // exhaust
  line(ctx, [[-21, 74], [-28, 84], [-29, 150], [-27, 216]], 1.6, STEEL);
  for (const s of [-1, 1]) line(ctx, [[s * 20, 104], [s * 28, 101]], 2, STEEL);
  for (const s of [-1, 1]) disc(ctx, s * 29, 101, 3.4, STEEL);

  ctx.fillStyle = RED;
  ctx.fill(BODY);
  ctx.fillStyle = RED_DARK;
  ctx.fill(FLANK);
  ctx.fillStyle = RED_LIGHT;
  ctx.fill(SHINE);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(0, 6.5, 8, 4, 0, 0, TAU);        // radiator mouth
  ctx.fill();
  for (let y = 78; y <= 98; y += 5) {          // louvres
    for (const s of [-1, 1]) line(ctx, [[s * 8, y], [s * 13, y + 1]], 1.6, RED_DARK);
  }
  disc(ctx, 0, 50, 11.5, CREAM);
  ctx.fillStyle = INK;
  ctx.font = `800 16px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('7', 0, 51);

  ctx.fillStyle = INK;
  ctx.fill(COCKPIT);
  ctx.fillStyle = RED_LIGHT;
  ctx.fill(TAIL);
  disc(ctx, 0, 172, 5, STEEL);                 // fuel cap
  disc(ctx, 0, 172, 2.6, '#8d897d');
  box(ctx, -13, 126, 26, 13, 6, '#e6dfc9');    // the driver
  line(ctx, [[-10, 128], [-6, 117]], 5, '#e6dfc9');
  line(ctx, [[10, 128], [6, 117]], 5, '#e6dfc9');
  ctx.strokeStyle = '#7d5a34';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(0, 116, 9, 3.4, 0, 0, TAU);
  ctx.stroke();
  disc(ctx, 0, 133, 8.5, HELMET);
  box(ctx, -7, 124.6, 14, 4, 2, INK);
  ctx.strokeStyle = 'rgba(214,232,238,0.85)';  // windscreen
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 126, 20, -Math.PI * 0.82, -Math.PI * 0.18);
  ctx.stroke();
  ctx.restore();
}

// --- The crew ----------------------------------------------------------------

// a wheel lying flat by the crew
export function drawSpare(ctx, x, y, worn) {
  disc(ctx, x + 4, y + 4, 21, 'rgba(20,17,11,0.28)');
  disc(ctx, x, y, 21, worn ? '#3a352b' : INK);
  disc(ctx, x, y, 13.5, worn ? WORN : STEEL);
  disc(ctx, x, y, 11.5, '#2b271e');
  for (let a = 0; a < 6; a++) {
    const c = Math.cos(a * TAU / 6) * 12, s = Math.sin(a * TAU / 6) * 12;
    line(ctx, [[x, y], [x + c, y + s]], 1.4, worn ? WORN : STEEL);
  }
  disc(ctx, x, y, 3.6, GOLD);
}

// A mechanic, facing `turn` (0 = up the lane). pose: 'wait' | 'work' | 'cheer';
// stride swings the feet while running.
export function drawMan(ctx, x, y, turn, pose, color, stride = 0) {
  ctx.save();
  ctx.translate(x, y);
  disc(ctx, 4, 5, 12, 'rgba(20,17,11,0.25)');
  ctx.rotate(turn);
  ctx.lineCap = 'round';
  const kneel = pose === 'work' ? 8 : 1;
  box(ctx, -8, kneel - 5 - stride * 7, 6, 11, 3, INK);
  box(ctx, 2, kneel - 5 + stride * 7, 6, 11, 3, INK);
  const hands = pose === 'work' ? [[-3, -19], [3, -16]] : pose === 'cheer' ? [[-17, -11], [17, -11]] : [[-10, -11], [10, -11]];
  if (pose === 'work') {                       // the wheel gun
    box(ctx, -3, -27, 6, 14, 2, IRON);
    box(ctx, -1.8, -31, 3.6, 6, 1, GOLD);
  }
  line(ctx, [[-10, 0], hands[0]], 5.5, color);
  line(ctx, [[10, 0], hands[1]], 5.5, color);
  for (const [hx, hy] of hands) disc(ctx, hx, hy, 3, SKIN);
  box(ctx, -13, -5.5, 26, 12, 6, color);
  box(ctx, -5, -10, 10, 8, 4, CREAM);          // cap: peak, then crown
  disc(ctx, 0, -1, 6.6, CREAM);
  disc(ctx, 0, -1, 1.4, '#b7ae97');
  ctx.restore();
}

// the crew chief's sign; raised (0..1) swings it out of the way, level turns
// the lettering back upright when the scene lies on its side
export function drawSign(ctx, x, y, go, raised, level) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-raised * 1.1);
  line(ctx, [[10, -10], [44, -10]], 3, '#7d5a34');
  disc(ctx, 60, -6, 18, 'rgba(20,17,11,0.25)');
  disc(ctx, 57, -10, 18, CREAM);
  disc(ctx, 57, -10, 15.5, go ? '#2f7d3f' : RED);
  ctx.fillStyle = CREAM;
  ctx.font = `800 ${go ? 14 : 10}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.translate(57, -10);
  ctx.rotate(level);
  ctx.fillText(go ? 'GO' : 'STOP', 0, 0.5);
  ctx.restore();
}
