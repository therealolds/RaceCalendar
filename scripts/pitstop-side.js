/* Pit Stop: the wheel being changed, seen from the side.
   Same car and same world units as from above (a wheel is 46 across). The
   origin is the front hub, y grows downwards, the car points left; on its
   right-hand side the drawing is mirrored. */

import {
  TAU, INK, CREAM, YELLOW, RED, RED_DARK, RED_LIGHT, STEEL, GOLD, IRON, ASPHALT, SKIN, HELMET,
  WORN, FONT, disc, box, line
} from './paint.js';

const RADIUS = 23;        // of a wheel, in world units
const REAR = 136;         // from the front hub to the rear one
const WALL = 6;           // how far below the hub the floor meets the background
const FLOOR = 29;         // the ground under the car, up on its jacks

const BODY = new Path2D('M-48 -1C-48 -8 -43 -12 -32 -14C-5 -19 30 -22 60 -24L97 -22C99 -30 104 -33 111 -32C136 -28 166 -15 182 -2C176 6 160 10 140 11H-28C-41 10 -48 6 -48 -1z');
const BELLY = new Path2D('M-47 2C-20 6 100 7 180 0C174 6 160 10 140 11H-28C-40 10 -46 7 -47 2z');
const SHINE = new Path2D('M-36 -10.5C-5 -15.5 30 -18.5 58 -20.5V-18C30 -16 -5 -12.5 -35 -8z');
const TAIL_SHINE = new Path2D('M106 -28C130 -26 153 -17 171 -6C150 -14 128 -21 106 -23.5z');
const COCKPIT = new Path2D('M61 -24.3C64 -16 91 -14 97.5 -22.5z');
const SCREEN = new Path2D('M58 -24L68 -37C70 -33 71 -28 71 -23.5z');

// worn asphalt, the same every time
const SPECKS = Array.from({ length: 80 }, (_, i) => {
  const r = n => { const v = Math.sin((i + 1) * n) * 43758.5; return v - Math.floor(v); };
  return [r(12.9) * 400 - 200, WALL + 8 + r(78.2) * 150, 0.5 + r(37.7) * 1.1, r(5.3) > 0.5];
});

// --- Behind the car ------------------------------------------------------------

function onlooker(ctx, x, y, color, side) {
  box(ctx, x - 9, y, 18, 30, 6, color);
  disc(ctx, x, y - 5, 5.6, SKIN);
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.arc(x, y - 6.5, 6, Math.PI, TAU);
  ctx.fill();
  box(ctx, side > 0 ? x - 1 : x - 9, y - 7.5, 10, 2, 1, CREAM);
}

// calls draw(x, n) for every place `every` apart that shows between x0 and x1
function along(x0, x1, every, draw) {
  for (let n = Math.floor(x0 / every) - 1; n * every < x1 + every; n++) draw(n * every, n);
}

function garages(ctx, x0, x1, top, time) {
  const w = x1 - x0;
  ctx.fillStyle = '#9cc3dd';
  ctx.fillRect(x0, top, w, WALL - top);
  ctx.fillStyle = '#e6dfc9';                   // the building, then the open boxes
  ctx.fillRect(x0, -136, w, 80);
  ctx.fillStyle = '#a39b86';
  ctx.fillRect(x0, -140, w, 5);
  ctx.fillStyle = '#38332a';
  ctx.fillRect(x0, -76, w, WALL + 76);
  along(x0, x1, 150, x => {
    for (const [tx, ty] of [[22, -30], [46, -30], [34, -50]]) {      // tyres in the back
      disc(ctx, x + tx, ty, 11.5, INK);
      disc(ctx, x + tx, ty, 6, '#6b6353');
      disc(ctx, x + tx, ty, 4.6, '#26221a');
    }
    ctx.fillStyle = '#a39b86';                 // pillar, with the box number above
    ctx.fillRect(x - 5, -76, 10, WALL + 76);
    ctx.fillStyle = 'rgba(20,17,11,0.2)';
    ctx.fillRect(x + 2, -76, 3, WALL + 76);
  });
  ctx.fillStyle = RED_DARK;
  ctx.font = `800 17px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  along(x0, x1, 150, (x, n) => ctx.fillText(`BOX ${((n % 9) + 9) % 9 + 5}`, x + 75, -119));
  along(x0, x1, 150, (x, n) => {
    onlooker(ctx, x + 84, -36 + Math.sin(time * 5 + n), '#a5352a', -1);
    onlooker(ctx, x + 118, -34 + Math.sin(time * 4 + n * 2), '#2f5d8a', 1);
  });
  ctx.fillStyle = '#7d5a34';                   // pit counter
  ctx.fillRect(x0, -18, w, WALL + 18);
  ctx.fillStyle = '#a98233';
  ctx.fillRect(x0, -20, w, 3.5);
  ctx.fillStyle = 'rgba(20,17,11,0.2)';
  along(x0, x1, 15, x => ctx.fillRect(x, -16.5, 1, WALL + 16.5));
  along(x0, x1, 150, x => {
    box(ctx, x + 60, -30, 9, 10, 1.5, STEEL);                        // oil can
    line(ctx, [[x + 68, -27], [x + 74, -32]], 1.6, STEEL);
    box(ctx, x + 134, -27, 8, 7, 1, RED);
  });
  // striped awning over it all
  ctx.fillStyle = 'rgba(20,17,11,0.35)';
  ctx.fillRect(x0, -66, w, 9);
  along(x0, x1, 14, (x, n) => {
    ctx.fillStyle = n & 1 ? CREAM : RED;
    ctx.fillRect(x, -104, 14.2, 40.8);
    ctx.beginPath();
    ctx.arc(x + 7, -64, 7, 0, Math.PI);
    ctx.fill();
  });
  ctx.fillStyle = '#a39b86';                   // concrete apron
  ctx.fillRect(x0, WALL, w, 7);
}

function trackside(ctx, x0, x1, top, time) {
  const w = x1 - x0;
  ctx.fillStyle = '#9cc3dd';
  ctx.fillRect(x0, top, w, WALL - top);
  along(x0, x1, 190, x => {                    // flat-bottomed clouds
    ctx.fillStyle = '#eef3f2';
    ctx.beginPath();
    for (const [cx, r] of [[40, 9], [54, 14], [71, 11]]) {
      ctx.moveTo(x + cx + r, -104);
      ctx.arc(x + cx, -104, r, 0, Math.PI, true);
    }
    ctx.fill();
  });
  along(x0, x1, 34, (x, n) => {
    const r = 13 + 5 * Math.sin(n * 2.4);
    disc(ctx, x, -52, r, '#48662f');
    disc(ctx, x - r * 0.2, -52 - r * 0.25, r * 0.7, '#5b7c3a');
  });
  ctx.fillStyle = '#6f8a3d';
  ctx.fillRect(x0, -50, w, WALL + 50);
  ctx.fillStyle = '#86a14c';
  ctx.fillRect(x0, -50, w, 3);
  const coats = ['#2f5d8a', '#a5352a', '#8a7a4c', '#4a4438', '#3c6b98'];
  along(x0, x1, 27, (x, n) => {
    const k = ((n % 5) + 5) % 5;
    if (k !== 3) onlooker(ctx, x + k * 2, -33 + Math.sin(time * 4 + n * 1.7), coats[k], n & 1 ? 1 : -1);
  });
  along(x0, x1, 42, x => {                     // straw bales
    box(ctx, x, -16, 40.5, WALL + 16, 3, '#d3ab4f');
    ctx.fillStyle = '#a98233';
    ctx.fillRect(x + 11, -16, 1.8, WALL + 16);
    ctx.fillRect(x + 27, -16, 1.8, WALL + 16);
    ctx.fillStyle = '#e2c273';
    ctx.fillRect(x + 3, -16, 35, 2);
  });
}

// --- The car ---------------------------------------------------------------------

// A wire wheel, face on, `r` across its radius. The gold nut is 0.15 r: that
// is what has to fit inside the ring's small circle.
export function drawWheelSide(ctx, x, y, r, ang, worn, nut = true) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r / 100, r / 100);
  ctx.lineCap = 'butt';
  disc(ctx, 9, 10, 100, 'rgba(20,17,11,0.3)');
  disc(ctx, 0, 0, 100, worn ? '#3a352b' : INK);
  const arc = (radius, a, b, width, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(0, 0, radius, a, b);
    ctx.stroke();
  };
  ctx.save();
  ctx.rotate(ang);
  for (let a = 0; a < 36; a++) arc(96, a * TAU / 36, (a + 0.55) * TAU / 36, 8, worn ? '#575044' : '#4a463c');
  if (worn) {                                  // scuffed through to the canvas
    for (const [a, len] of [[0.4, 0.5], [2.2, 0.8], [4.4, 0.45]]) arc(93, a, a + len, 14, WORN);
  } else {                                     // still wearing its white mark
    arc(77, -0.4, 0.4, 5, CREAM);
    arc(77, Math.PI - 0.4, Math.PI + 0.4, 5, CREAM);
  }
  ctx.restore();
  arc(84, 0, TAU, 2, worn ? '#575044' : '#38342a');
  arc(88, Math.PI * 1.08, Math.PI * 1.55, 5, 'rgba(243,238,221,0.2)');

  disc(ctx, 0, 0, 63, worn ? '#7d796d' : '#8d897d');
  disc(ctx, 0, 0, 53, '#26221a');
  disc(ctx, 0, 0, 36, IRON);                   // the brake drum behind the spokes
  arc(30, 0, TAU, 2, '#6f695b');
  arc(58, 0, TAU, 6, worn ? '#aaa699' : STEEL);
  arc(58, Math.PI * 1.05, Math.PI * 1.6, 6, CREAM);
  ctx.save();
  ctx.rotate(ang);
  for (let i = 0; i < 24; i++) {               // laced in crossing pairs
    const a = i * TAU / 24, b = a + (i & 1 ? 0.62 : -0.62);
    line(ctx, [[Math.cos(b) * 19, Math.sin(b) * 19], [Math.cos(a) * 56, Math.sin(a) * 56]],
      2.4, i & 1 ? (worn ? '#a19d90' : STEEL) : '#8d897d');
  }
  ctx.restore();
  disc(ctx, 0, 0, 20, INK);
  if (nut) drawNut(ctx, ang);
  ctx.restore();
}

// knock-off nut with its two ears, on the wheel's 100-unit grid
function drawNut(ctx, ang) {
  disc(ctx, 0, 0, 15, GOLD);
  ctx.save();
  ctx.rotate(ang);
  box(ctx, -13.5, -4, 27, 8, 4, '#ecca6d');
  ctx.restore();
  disc(ctx, 0, 0, 4.5, INK);
}

function drawHub(ctx, x) {
  line(ctx, [[x - 9, -12], [x, 0], [x + 9, -12]], 3, '#3b372d');
  line(ctx, [[x - 12, 9], [x, 0], [x + 12, 9]], 3, '#3b372d');
  disc(ctx, x + 1.5, 2, 12.5, 'rgba(20,17,11,0.35)');
  disc(ctx, x, 0, 12.5, IRON);
  disc(ctx, x, 0, 10, '#6f695b');
  disc(ctx, x, 0, 8, IRON);
  for (let i = 0; i < 6; i++) disc(ctx, x + Math.cos(i * TAU / 6) * 6, Math.sin(i * TAU / 6) * 6, 1, INK);
  disc(ctx, x, 0, 3.4, STEEL);
  disc(ctx, x, 0, 1.6, INK);
}

function jack(ctx, x) {
  line(ctx, [[x - 9, FLOOR - 3], [x + 5, 12]], 3.4, '#8a7a4c');
  line(ctx, [[x + 11, FLOOR - 3], [x + 1, 14]], 3.4, '#6d603a');
  box(ctx, x - 14, FLOOR - 5, 30, 4.5, 2, '#4a4438');
  disc(ctx, x - 9, FLOOR, 3, INK);
  disc(ctx, x + 11, FLOOR, 3, INK);
}

function drawCarSide(ctx, left) {
  ctx.lineCap = 'round';
  jack(ctx, -36);
  jack(ctx, 170);
  box(ctx, 76, -33, 21, 20, 7, '#e6dfc9');     // the driver
  line(ctx, [[82, -27], [74, -22], [68, -27]], 5, '#e6dfc9');
  line(ctx, [[70, -32], [66, -22]], 2.4, '#7d5a34');
  box(ctx, 80.5, -40, 8, 8.5, 3, SKIN);
  disc(ctx, 87, -39.5, 7.4, HELMET);
  box(ctx, 79, -42, 7, 4.4, 2, INK);
  ctx.fillStyle = 'rgba(214,232,238,0.55)';
  ctx.fill(SCREEN);
  line(ctx, [[58, -24], [68, -37]], 1.8, STEEL);

  ctx.fillStyle = RED;
  ctx.fill(BODY);
  ctx.fillStyle = RED_DARK;
  ctx.fill(BELLY);
  ctx.fillStyle = RED_LIGHT;
  ctx.fill(SHINE);
  ctx.fill(TAIL_SHINE);
  ctx.fillStyle = INK;
  ctx.fill(COCKPIT);
  ctx.beginPath();
  ctx.ellipse(-46, -1, 2.6, 6, 0.1, 0, TAU);   // radiator mouth
  ctx.fill();
  for (let x = 25; x <= 37; x += 4) line(ctx, [[x, -12], [x - 1.5, -3]], 1.6, RED_DARK);
  for (const x of [16, 66, 104, 150]) disc(ctx, x, 7.5, 0.9, RED_LIGHT);                 // rivets
  disc(ctx, 124, -28.5, 3, STEEL);             // fuel cap
  if (left) {                                  // exhaust
    line(ctx, [[24, -1], [34, 4], [100, 5], [170, 3]], 5.5, '#6b6353');
    line(ctx, [[25, -1.8], [34, 3], [100, 4], [170, 2]], 1.6, STEEL);
  }
  disc(ctx, 51, -8, 9.5, CREAM);
}

// --- The whole picture -----------------------------------------------------------

/* hub: where the hub being worked on is, px. r: wheel radius, px.
   at: which wheel, as in WHEELS; it is left out, for drawWheelSide() to add.
   done: which of the four are already changed. */
export function drawSide(ctx, W, H, hub, r, at, done, time) {
  const k = r / RADIUS, left = at % 2 === 0, rear = at > 1;
  const x0 = -hub.x / k, x1 = (W - hub.x) / k, top = -hub.y / k, bottom = (H - hub.y) / k;
  ctx.save();
  ctx.translate(hub.x, hub.y);
  ctx.scale(k, k);

  // what stands behind is further away and slides less than the car
  const slide = -0.4 * hub.x / k;
  ctx.save();
  ctx.translate(slide, 0);
  (left ? garages : trackside)(ctx, x0 - slide, x1 - slide, top, time);
  ctx.restore();

  ctx.fillStyle = ASPHALT;
  ctx.fillRect(x0, WALL + (left ? 7 : 0), x1 - x0, Math.max(0, bottom));
  for (const [x, y, s, dark] of SPECKS) disc(ctx, x, y, s, dark ? 'rgba(20,17,11,0.13)' : 'rgba(243,238,221,0.12)');
  ctx.fillStyle = 'rgba(243,238,221,0.75)';    // the edge of the box
  along(x0, x1, 30, x => ctx.fillRect(x, 50, 19, 3));

  if (!left) ctx.scale(-1, 1);
  if (rear) ctx.translate(-REAR, 0);
  ctx.fillStyle = 'rgba(20,17,11,0.3)';
  ctx.beginPath();
  ctx.ellipse(70, FLOOR + 1, 122, 6, 0, 0, TAU);
  ctx.fill();
  drawCarSide(ctx, left);
  ctx.save();                                  // the number reads the right way round
  ctx.translate(51, -7.6);
  if (!left) ctx.scale(-1, 1);
  ctx.fillStyle = INK;
  ctx.font = `800 14px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('7', 0, 0);
  ctx.restore();
  const other = rear ? at - 2 : at + 2;
  drawHub(ctx, rear ? REAR : 0);
  drawWheelSide(ctx, rear ? 0 : REAR, 0, RADIUS, 0.3, !done[other]);
  ctx.restore();
}

// On a wide canvas the car's other wheel shows too: point at the right one
export function drawPointer(ctx, W, hub, r, at, time) {
  const other = hub.x + (at % 2 === 0 ? 1 : -1) * (at > 1 ? -1 : 1) * REAR * r / RADIUS;
  if (other < -r || other > W + r) return;
  const y = hub.y - r * 1.12 - 5 - 4 * Math.abs(Math.sin(time * 5)), s = r * 0.24;
  ctx.beginPath();
  ctx.moveTo(hub.x, y);
  ctx.lineTo(hub.x - s, y - s * 1.2);
  ctx.lineTo(hub.x + s, y - s * 1.2);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = YELLOW;
  ctx.fill();
}

// The gun as it bites, held from the lower right. back: 0 on the nut … 1 gone
export function drawGun(ctx, x, y, r, back) {
  ctx.save();
  ctx.translate(x + back * r * 2.6, y + back * r * 2.2);
  ctx.scale(r / 100, r / 100);
  ctx.rotate(0.7);
  ctx.lineCap = 'round';
  box(ctx, 118, -34, 950, 68, 26, '#2f5d8a');  // sleeve, cuff, hand
  box(ctx, 130, -28, 930, 12, 6, '#4f82b3');
  box(ctx, 108, -37, 26, 74, 10, CREAM);
  box(ctx, 26, -21, 100, 42, 10, IRON);        // the gun
  box(ctx, 34, -16, 84, 8, 4, '#8d897d');
  box(ctx, 8, -15, 26, 30, 6, STEEL);
  for (const hy of [-24, -8, 8]) box(ctx, 72, hy, 44, 17, 8, SKIN);
  drawNut(ctx, 0);
  ctx.restore();
}
