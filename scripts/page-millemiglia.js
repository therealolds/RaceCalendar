/* Mille Miglia: endless open-road driver, seen from behind the wheel.
   Pseudo-3D "OutRun style" rendering: the road model is a flat list of
   centreline samples; every screen scanline below the horizon is
   projected to a forward distance and drawn as a thin strip, so curves
   ahead bend away naturally. Simulation stays in flat world space. */

import { initShell } from './ui.js';
import { drawCar, TRAFFIC, PLAYER } from './millemiglia-cars.js';
import { hex, mixC, css, drawHills, drawClouds } from './millemiglia-horizon.js';

const BEST_KEY = 'rc-mille-best';
const SOUND_KEY = 'rc-mille-sound';

// storage can be blocked by the browser: play on, just without records
const load = key => { try { return localStorage.getItem(key); } catch { return null; } };
const save = (key, val) => { try { localStorage.setItem(key, val); } catch { /* same */ } };
const loadBest = () => Number(load(BEST_KEY)) || 0;

const ROW = 4;            // road sample spacing, world px
const M_PER_PX = 0.17;    // world scale for the km / km-h readouts

// projection
const HORIZON_F = 0.38;   // horizon height as a fraction of the canvas
const Z_NEAR = 130;       // perspective constant
const Z_MAX = 2800;       // draw distance, world px
const LS = 2.2;           // lateral screen scale at the bumper
const CAR_AHEAD = 30;     // the car sits this far ahead of the camera
const KERB_W = 9;         // kerb width, world px
const CAR_HALF = 18;      // half the car's track width, world px (~40 screen px / LS)
const CAR_UP = 58;        // the car is drawn this far above the bottom edge, screen px
const Z_GONE = -90;       // anything further behind than this has left the screen
const FOLLOW_GAP = 90;    // traffic closer than this tucks in behind, world px
const RESTART_MS = 600;   // taps right after a crash are still steering, not "again"

// --- The route ------------------------------------------------------------------
// The 1955 course, Brescia to Rome and back: towns with their distance from
// the start in real km (the time controls are documented, the towns between
// them approximate). The road itself is random; one km of game counts for a
// hundred of these, so a full lap is 16 km. After Brescia it starts again.
// Every town shows a landmark by the road: landmarks/<art>.svg.
const ROUTE = [
  { name: 'Verona', km: 67, art: 'verona', place: 'Arena' },
  { name: 'Padova', km: 148, art: 'padova', place: 'Basilica del Santo' },
  { name: 'Ferrara', km: 225, art: 'ferrara', place: 'Castello Estense' },
  { name: 'Ravenna', km: 303, art: 'ravenna', place: 'Mausoleo di Teodorico' },
  { name: 'Rimini', km: 380, art: 'rimini', place: 'Palazzo dell’Arengo' },
  { name: 'Ancona', km: 480, art: 'ancona', place: 'Arco di Traiano' },
  { name: 'Pescara', km: 635, art: 'pescara', place: 'Trabocco' },
  { name: 'L’Aquila', km: 740, art: 'laquila', place: 'Santa Maria di Collemaggio' },
  { name: 'Roma', km: 875, art: 'roma', place: 'Colosseo' },
  { name: 'Siena', km: 1101, art: 'siena', place: 'Torre del Mangia' },
  { name: 'Firenze', km: 1171, art: 'firenze', place: 'Santa Maria del Fiore' },
  { name: 'Bologna', km: 1278, art: 'bologna', place: 'Le Due Torri' },
  { name: 'Modena', km: 1317, art: 'modena', place: 'Ghirlandina' },
  { name: 'Cremona', km: 1463, art: 'cremona', place: 'Torrazzo' },
  { name: 'Mantova', km: 1529, art: 'mantova', place: 'Sant’Andrea' },
  { name: 'Brescia', km: 1597, art: 'brescia', place: 'Castello' }
];
const LAP_KM = ROUTE[ROUTE.length - 1].km;

// the n-th town on the way, counting on through the laps
const stopAt = n => ROUTE[n % ROUTE.length];
const townAt = n => stopAt(n).name;
const lapOf = n => Math.floor(n / ROUTE.length) + 1;
const townDist = n => ((lapOf(n) - 1) * LAP_KM + ROUTE[n % ROUTE.length].km) * 10;  // game metres
function townsPassed(metres) {
  let n = 0;
  while (townDist(n) <= metres) n++;
  return n;
}

// roadside dressing: spectators' clothes and farmhouse walls
const CROWD_COLORS = ['#7a4a3a', '#44548a', '#8a8060', '#57683f', '#a8683a', '#6f4a66'];
const HOUSE_WALLS = ['#d8c49a', '#c9a87a', '#e0d3ae', '#b98d6b'];

// --- Day-night cycle ----------------------------------------------------------
// An 8 km loop: midday at 0, sunset at 2, night at 4, dawn at 6, midday
// again at 8. Each look holds for its 2 km band and blends into the next
// over the last 600 m, so the shift lands right on the kilometre marks.

// light is what the time of day does to the colours of the land
const SKY_KEYS = [
  { // midday: blue sky, full visibility
    skyTop: hex('#4a80c4'), skyBot: hex('#a9c9e0'), haze: hex('#9fb8c8'),
    light: [1, 1, 1], tarmac: hex('#6f6a5c'),
    cloud: hex('#ffffff'), cloudLow: hex('#cfdde8'), cloudA: 0.92,
    kerbA: hex('#c62f1e'), kerbB: hex('#e8e2cf'),
    stars: 0, night: 0, view: Z_MAX
  },
  { // sunset: red tones, the light going
    skyTop: hex('#54284a'), skyBot: hex('#e06a34'), haze: hex('#c25c2c'),
    light: [1.02, 0.68, 0.66], tarmac: hex('#57503f'),
    cloud: hex('#f6a878'), cloudLow: hex('#9c4f58'), cloudA: 0.85,
    kerbA: hex('#b03a20'), kerbB: hex('#d8b98c'),
    stars: 0.12, night: 0, view: 2500
  },
  { // night: black, moon and stars, headlights only
    skyTop: hex('#0c0b07'), skyBot: hex('#262010'), haze: hex('#12100a'),
    light: [0.42, 0.32, 0.26], tarmac: hex('#453f32'),
    cloud: hex('#2c2920'), cloudLow: hex('#1c1a13'), cloudA: 0.7,
    kerbA: hex('#c62f1e'), kerbB: hex('#e8e2cf'),
    stars: 1, night: 1, view: 780
  },
  { // dawn: the sun creeping back up
    skyTop: hex('#2f3554'), skyBot: hex('#d4885c'), haze: hex('#b87a5a'),
    light: [0.84, 0.7, 0.76], tarmac: hex('#5d5648'),
    cloud: hex('#efbfa6'), cloudLow: hex('#8d6f82'), cloudA: 0.85,
    kerbA: hex('#b84a30'), kerbB: hex('#e3c8a8'),
    stars: 0.18, night: 0, view: 2500
  }
];

function palette(km) {
  const b = (km % 8) / 2;                     // band position in [0, 4)
  const i = Math.floor(b);
  const f = b - i;
  let t = f < 0.7 ? 0 : (f - 0.7) / 0.3;      // blend over the band's last 600 m
  t = t * t * (3 - 2 * t);
  const A = SKY_KEYS[i], B = SKY_KEYS[(i + 1) % 4];
  const out = {};
  for (const k in A) {
    out[k] = Array.isArray(A[k]) ? mixC(A[k], B[k], t) : A[k] + (B[k] - A[k]) * t;
  }
  return out;
}

// sun position on its arc: elevation is 1 at midday, 0 on the horizon at
// sunset (2 km) and dawn (6 km), below it through the night; azimuth runs
// east to west, so it rises on the right and sets on the left
function sunPos(km) {
  const a = Math.PI * (km % 8) / 4;
  return { el: Math.cos(a), az: Math.sin(a) };  // az: -1 at dawn, +1 at sunset
}

// --- The land ---------------------------------------------------------------------
// It changes with the real route: the Po plain, the Adriatic on the left down
// to Pescara, the Abruzzo mountains, Lazio and Tuscany, the woods of the Futa
// pass, Emilia. On both sides runs a patchwork of fields; `to` is where each
// stretch ends, in km from Brescia, and repeated entries are more frequent.
const LANDS = [
  { to: 335, verge: '#42703a', fields: ['pasture', 'pasture', 'wheat', 'wheat', 'earth', 'vines'], trees: ['poplar', 'poplar', 'oak'] },
  { to: 650, verge: '#61803f', fields: ['pasture', 'wheat', 'vines', 'grove'], trees: ['pine', 'pine', 'olive', 'cypress'], sea: true },
  { to: 800, verge: '#5f6f3c', fields: ['scrub', 'scrub', 'pasture', 'earth'], trees: ['oak', 'fir', 'olive'] },
  { to: 1185, verge: '#74803f', fields: ['gold', 'gold', 'wheat', 'vines', 'poppies', 'grove'], trees: ['cypress', 'cypress', 'cypress', 'pine', 'olive'] },
  { to: 1270, verge: '#365c31', fields: ['wood', 'wood', 'wood', 'pasture'], trees: ['fir', 'fir', 'oak'], dense: true },
  { to: LAP_KM, verge: '#42703a', fields: ['pasture', 'wheat', 'earth', 'vines', 'vines'], trees: ['poplar', 'poplar', 'oak'] }
].map(l => ({ ...l, verge: hex(l.verge) }));

// rows: crops planted in lines that run along the road; furrows: across it
const FIELDS = {
  pasture: { c: hex('#4d7c3c') },
  wheat: { c: hex('#84994a') },
  gold: { c: hex('#b59c4e') },
  earth: { c: hex('#80603f'), furrows: true },
  vines: { c: hex('#8a7d4c'), rows: hex('#35622f') },
  poppies: { c: hex('#7f9446'), rows: hex('#b8452e') },
  grove: { c: hex('#8d8a55'), rows: hex('#76855c') },
  scrub: { c: hex('#7c7a4c') },
  wood: { c: hex('#28472b') },
  sea: { c: hex('#3f86a3') }
};
const SAND = hex('#d9c48f'), FOAM = hex('#f0f0e4');

// race km at a world position
const raceKm = w => Math.max(0, (w - CAR_AHEAD - carZ) * M_PER_PX / 10) % LAP_KM;
const landAt = w => { const km = raceKm(w); return LANDS.find(l => km < l.to); };
// Rimini and Ancona keep some land on the sea side, for their landmarks
const seaAt = w => landAt(w).sea && ![380, 480].some(km => Math.abs(raceKm(w) - km) < 9);

const pick = list => list[Math.floor(Math.random() * list.length)];

// repeatable randomness, for what is not worth storing: grain and tufts
const GRAIN = Float32Array.from({ length: 1024 }, () => Math.random());
const grain = i => GRAIN[i & 1023];
function ripple(x) {                         // the same, smoothed along x
  const i = Math.floor(x), t = x - i;
  return grain(i) + (grain(i + 1) - grain(i)) * t * t * (3 - 2 * t);
}
// how far from the kerb the water starts
const shoreAt = w => 58 + 40 * ripple(w / 420);

let fields = [[], []];    // left and right: { w0, w1, f, edge, sea }

function ensureFields() {
  for (const side of [0, 1]) {
    const list = fields[side];
    let w = list.length ? list[list.length - 1].w1 : s - 200;
    while (w < s + Z_MAX + 200) {
      const sea = side === 0 && seaAt(w);
      const len = sea ? 120 : 260 + Math.random() * 620;
      list.push({
        w0: w, w1: w + len, sea,
        f: FIELDS[sea ? 'sea' : pick(landAt(w).fields)],
        edge: 22 + Math.random() * 34        // where the verge ends, world px
      });
      w += len;
    }
    while (list[0].w1 < s - 100) list.shift();
  }
}

// how far the headlights carry at night, world px
const headlightAt = z => clamp((560 - z) / 440, 0, 1);

const canvas = document.getElementById('road');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlaySub = document.getElementById('overlay-sub');
const btnL = document.getElementById('steer-left');
const btnR = document.getElementById('steer-right');
const odoEl = document.getElementById('odo');
const dashEl = document.querySelector('.dash');
const brakeGaugeEl = document.getElementById('brake-gauge');
const brakeFillEl = document.getElementById('brake-fill');
const nextTownEl = document.getElementById('next-town');
const toastEl = document.getElementById('toast');
const pauseBtn = document.getElementById('btn-pause');
const soundBtn = document.getElementById('btn-sound');
let needleEl = null;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

let W = 0, H = 0, DPR = 0;
let worldW = 0;           // width of the corridor the road wanders in, fixed for a run
let carZ = 0;             // forward distance of the scanline our car is drawn on
let phase = 'ready';      // ready | run | pause | crash
let steerL = false, steerR = false;
let brakePedal = false;   // holding the dashboard — a mouse can't press both buttons
let raf = 0, lastT = 0;
let warm = 1;             // time runs slow for a moment after a pause, then at 1
let crashAt = 0;          // when the last crash happened, ms
let bestBefore = 0;       // the record this run has to beat
let stars = [];

// run state
let s = 0;                // camera world position, px
let speed = 0;            // px/s
let runT = 0;             // seconds since green light
let dist = 0;             // metres
let skyDist = 0;          // metres on the day-night clock (see step)
let carX = 0, carVX = 0;  // world lateral position / velocity
let roadHalf = 80;
let traffic = [];         // { w: world position px, lane: -1|0|1, v: px/s, color }
let spills = [];          // { w, lane } — static oil patches on the tarmac
let scenery = [];         // trees, houses, crowds along the verges
let gates = [];           // { w, name } — a banner over the road at every town
let towns = 0;            // towns passed so far
let gatesUp = 0;          // banners put up so far
let sights = [];          // { w, art, side } — the towns' landmarks
let slipT = 0;            // seconds of slide left after hitting oil
let slideDir = 0;         // which way the slide is going: -1 left, 1 right
let slideRoadV = 0;       // sideways speed of the road under the slide, px/s
let brakeHeat = 0;        // drum temperature, 0..1
let brakeFade = false;    // overheated: no brakes until the drums cool
let nextSpawnS = 0;
let nextSceneryS = 0;

const OIL_SHARE = 0.15;   // this share of hazard spawns is oil instead of a car

// the landmarks, drawn once to a bitmap: scaling an SVG at every frame is slow
const SIGHT_FAR = 2000;   // they come into view this far away, world px
const art = {};
for (const { art: id } of ROUTE) {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    art[id] = c;
  };
  img.src = `landmarks/${id}.svg`;
}

const horizonY = () => Math.round(H * HORIZON_F);

// world position of our car — where it is seen, so that what you hit is
// what you see
const carW = () => s + CAR_AHEAD + carZ;

// --- Road generation ---------------------------------------------------------

let rows = [], baseIdx = 0;
let genCenter = 0, genHeading = 0, curv = 0, targetCurv = 0, curvRun = 0;

function pushRow() {
  curvRun -= ROW;
  if (curvRun <= 0) {
    curvRun = 250 + Math.random() * 850;
    targetCurv = Math.random() < 0.25 ? 0 : (Math.random() * 2 - 1) * 0.0016;
  }
  // the road stays inside a corridor: when the bend needed to straighten up
  // before the edge gets tight enough, take it, and carry on inwards after
  const minC = roadHalf * 0.75, maxC = worldW - roadHalf * 0.75;
  const out = Math.sign(genHeading);
  const room = Math.max(out > 0 ? maxC - genCenter : genCenter - minC, 1);
  const need = genHeading * genHeading / (2 * room);
  if (need > 0.0006) {
    targetCurv = -out * Math.abs(targetCurv);
    curv += (-out * Math.min(need * 1.25, 0.006) - curv) * 0.12;
  } else {
    curv += (targetCurv - curv) * 0.04;
  }
  // gentle pull toward the middle so the road never wanders too far
  const pull = (worldW / 2 - genCenter) * 0.000004;
  genHeading = clamp(genHeading + (curv + pull) * ROW, -0.55, 0.55);
  genCenter += genHeading * ROW;
  rows.push(genCenter);
}

function ensureRows() {
  const needed = Math.floor((s + Z_MAX + CAR_AHEAD) / ROW) + 8;
  while (baseIdx + rows.length <= needed) pushRow();
  const drop = Math.floor(s / ROW) - baseIdx - 20;
  if (drop > 400) { rows.splice(0, drop); baseIdx += drop; }
}

const centerAt = idx => rows[clamp(idx - baseIdx, 0, rows.length - 1)];

// --- Simulation ---------------------------------------------------------------

// sideways speed of the road under the car, px/s
function roadVX() {
  const i = Math.round(carW() / ROW);
  return (centerAt(i + 5) - centerAt(i - 5)) / (10 * ROW) * speed;
}

// lateral world position of a lane-bound hazard (car or oil spill)
function laneX(t) {
  return centerAt(Math.round(t.w / ROW)) + t.lane * 0.45 * roadHalf;
}

function spawnHazard() {
  const w = s + Z_MAX + 100;                 // just beyond the haze
  const free = [-1, 0, 1].filter(l =>
    !traffic.some(t => t.lane === l && Math.abs(t.w - w) < FOLLOW_GAP));
  if (!free.length) return;
  const lane = free[Math.floor(Math.random() * free.length)];
  if (Math.random() < OIL_SHARE) {
    spills.push({ kind: 'oil', w, lane });
    return;
  }
  const who = pick(TRAFFIC);
  const [slow, fast] = who.pace, [first, last] = who.nums;
  traffic.push({
    kind: 'car', w, lane, model: who.model,
    v: speed * (slow + Math.random() * (fast - slow)),  // slower — you do the passing
    color: pick(who.colors),
    num: first + Math.floor(Math.random() * (last - first + 1))
  });
}

// lateral world position of a scenery item: pinned to the verge, so it
// follows the road's curves at a fixed offset past the kerb
function sceneryX(d) {
  return centerAt(Math.round(d.w / ROW)) + d.side * (roadHalf + d.off);
}

function makeCrowd(d) {
  d.kind = 'crowd';
  d.off = 24 + Math.random() * 18;           // packed right up to the kerb
  d.figs = Array.from({ length: 6 + Math.floor(Math.random() * 4) }, (_, i) => ({
    dx: i * 13 + Math.random() * 6 - 3,
    h: 17 + Math.random() * 6,
    color: CROWD_COLORS[Math.floor(Math.random() * CROWD_COLORS.length)],
    flag: Math.random() < 0.3,
    ph: Math.random() * Math.PI * 2
  }));
  return d;
}

// a town: its banner over the road and people on both sides of it
function spawnTown(n) {
  const w = townDist(n) / M_PER_PX + CAR_AHEAD + carZ;
  gates.push({ kind: 'gate', w, name: townAt(n) });
  sights.push({ kind: 'sight', w: w + 40, art: stopAt(n).art, side: 0 });
  for (const side of [-1, 1]) {
    for (const dw of [-170, -60, 50, 160]) scenery.push(makeCrowd({ w: w + dw, side }));
  }
}

// Landmarks are big: each goes on the side the road bends away from, or it
// would hide what is coming. Decided once the road beyond it exists.
function placeSight(d) {
  const i = Math.round(d.w / ROW);
  d.side = d.art === 'pescara' ? -1          // a trabocco belongs in the sea
    : centerAt(i + 175) > centerAt(i) ? -1 : 1;
  d.off = 46 + (art[d.art] ? art[d.art].width : 400) / 2 / LS;
  scenery = scenery.filter(o =>
    o.kind === 'crowd' || o.side !== d.side || Math.abs(o.w - d.w) > 260);
}

function spawnSceneryAt(w) {
  const land = landAt(w), r = Math.random();
  const d = { w, side: Math.random() < 0.5 ? -1 : 1 };
  if (r < (land.dense ? 0.86 : 0.55)) {
    d.kind = 'tree';
    d.tree = pick(land.trees);
    d.off = 30 + Math.random() * (land.dense ? 170 : 90);
    d.h = (land.dense ? 1.1 : 0.8) + Math.random() * 0.5;
  } else if (r < (land.dense ? 0.93 : 0.77)) {
    makeCrowd(d);
  } else {
    d.kind = 'house';
    d.off = 80 + Math.random() * 90;
    // now and then a casa cantoniera, the red house of the state roads
    d.anas = Math.random() < 0.2;
    d.wall = d.anas ? '#b3503b' : pick(HOUSE_WALLS);
    d.tower = Math.random() < 0.18;          // the village campanile
    d.flip = Math.random() < 0.5;
  }
  if (d.kind !== 'crowd' && seaAt(w)) d.side = 1;   // nothing grows on the beach
  scenery.push(d);
}

function step(dt) {
  runT += dt;
  // the throttle wants this much; braking drags below it, then the car
  // pulls back up once the pedal is released
  const targetSpeed = 200 + Math.min(runT * 1.8, 280);  // ramp tops out at ~155 s
  // both steering inputs together — or holding the dashboard — = brake.
  // 1955 drum brakes: they bite until the drums overheat, then fade to
  // nothing until they cool. No braking while sliding on oil — the
  // wheels have no grip to give.
  const braking = (brakePedal || (steerL && steerR)) && slipT <= 0 && !brakeFade;
  if (braking) {
    speed = Math.max(speed - 380 * dt, targetSpeed * 0.35);
    brakeHeat += dt / 2.4;                   // ~2.4 s of dragging to overheat
    if (brakeHeat >= 1) { brakeHeat = 1; brakeFade = true; }
  } else {
    speed = Math.min(targetSpeed, speed + 150 * dt);
    brakeHeat = Math.max(0, brakeHeat - dt / 7);  // cooling is much slower
    if (brakeFade && brakeHeat <= 0.55) brakeFade = false;
  }
  s += speed * dt;
  dist += speed * dt * M_PER_PX;
  // the sky runs on the old, faster ramp so sunset/night/dawn still land
  // at the same moments of a run even though the car accelerates slower
  skyDist += (200 + Math.min(runT * 3.5, 280)) * dt * M_PER_PX;
  ensureRows();
  ensureFields();

  const dir = (steerR ? 1 : 0) - (steerL ? 1 : 0);
  if (slipT > 0) {
    // on oil the car slides across the road, faster and faster: steering
    // against the slide stops it, and that brings the grip back. Measured
    // against the road, so a bend is no harder than a straight.
    const roadV = roadVX();
    carVX += roadV - slideRoadV + (slideDir * 130 + dir * 620) * dt;
    slideRoadV = roadV;
    if ((carVX - roadV) * slideDir <= 0) {
      slipT = 0;
      hint(0);
      say('Caught it!');
    }
  } else {
    carVX += dir * 1050 * dt;
    carVX *= Math.exp(-3 * dt);
  }
  if (slipT > 0) {
    slipT = Math.max(0, slipT - dt);
    if (!slipT) hint(0);
  }
  // no screen-edge clamp: the road may run past the screen's world extent
  // on narrow screens, and the off-road check below is the real boundary
  carX += carVX * dt;

  const carIdx = Math.floor(carW() / ROW);
  // the kerb counts as road, the grass doesn't: you crash the moment the
  // outer wheel pokes past the kerb's outer edge
  if (Math.abs(carX - centerAt(carIdx)) + CAR_HALF > roadHalf + KERB_W) {
    crash(slipT > 0 ? 'oil' : 'road');
    return;
  }

  // hazards: spawn, advance, cull, collide
  if (s >= nextSpawnS) {
    spawnHazard();
    const gap = 1500 - Math.min(runT * 9, 800);
    nextSpawnS = s + gap * (0.8 + Math.random() * 0.5);
  }
  if (s >= nextSceneryS) {
    spawnSceneryAt(s + Z_MAX + 120);
    nextSceneryS = s + (100 + Math.random() * 240) * (landAt(s + Z_MAX).dense ? 0.2 : 1);
  }
  while (townDist(gatesUp) / M_PER_PX < s + Z_MAX) spawnTown(gatesUp++);
  if (dist >= townDist(towns)) arrive(towns++);

  // front to back: whoever catches a slower car in the same lane tucks in
  // behind it instead of driving through
  traffic.sort((a, b) => b.w - a.w);
  const ahead = {};
  for (const t of traffic) {
    const a = ahead[t.lane];
    if (a && a.w - t.w < FOLLOW_GAP) t.v = Math.min(t.v, a.v);
    t.w += t.v * dt;
    ahead[t.lane] = t;
    if (!t.passed && t.w < carW()) {
      t.passed = true;
      passSound(Math.sign(laneX(t) - carX));
    }
  }
  const onScreen = o => o.w > s + CAR_AHEAD + Z_GONE;
  traffic = traffic.filter(onScreen);
  spills = spills.filter(onScreen);
  scenery = scenery.filter(onScreen);
  gates = gates.filter(onScreen);
  sights = sights.filter(onScreen);
  for (const d of sights) if (!d.side && d.w < s + SIGHT_FAR) placeSight(d);
  for (const t of traffic) {
    if (Math.abs(t.w - carW()) < 32 && Math.abs(carX - laneX(t)) < 24) {
      crash('traffic');
      return;
    }
  }
  if (slipT <= 0) {
    for (const o of spills) {
      if (!o.hit && Math.abs(o.w - carW()) < 18 && Math.abs(carX - laneX(o)) < 22) {
        o.hit = true;
        slipT = 1.6;
        // off towards the far verge: the most room there is to catch it
        slideDir = carX >= centerAt(carIdx) ? -1 : 1;
        slideRoadV = roadVX();
        carVX = slideRoadV + slideDir * 60;
        hint(-slideDir);
        say(slideDir > 0 ? '◀ Countersteer!' : 'Countersteer! ▶');
        buzz(70);
        break;
      }
    }
  }
}

// --- Rendering ------------------------------------------------------------------

// what hangs in the sky; its colours are painted with the ground
function drawSky(hy, pal, sun) {
  const { el, az } = sun;
  ctx.save();                                // nothing up here shows below the horizon
  ctx.beginPath();
  ctx.rect(0, 0, W, hy);
  ctx.clip();

  if (pal.stars > 0.02) {
    ctx.fillStyle = `rgba(232, 226, 207, ${(0.8 * pal.stars).toFixed(3)})`;
    for (const st of stars) ctx.fillRect(st.x, st.y, st.r, st.r);
  }

  // the sun, arcing east to west across the sky
  if (el > -0.22) {
    const low = 1 - clamp(el, 0, 1);         // 1 when sitting on the horizon
    const x = W * (0.5 - 0.34 * az);         // rises right, sets left
    const y = hy * (1 - 0.78 * el);
    const r = 13 + 9 * low;
    const c = mixC(hex('#ffedb0'), hex('#e8531f'), low);
    ctx.fillStyle = css(c);
    ctx.globalAlpha = 0.25;                  // soft glow
    ctx.beginPath();
    ctx.arc(x, y, r * 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // the moon over the hills, night only
  if (pal.night > 0.02) {
    ctx.globalAlpha = pal.night;
    ctx.fillStyle = '#e8e2cf';
    ctx.beginPath();
    ctx.arc(W * 0.78, hy * 0.42, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d5cdb4';
    ctx.beginPath();
    ctx.arc(W * 0.78 - 4, hy * 0.42 - 3, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// The hour's light on trees, houses, people and cars, a little gentler than on
// the land; at night what we see of them is in our own headlights.
let objLight = [1, 1, 1], litAt = '';
const litColors = new Map();
function setObjLight(pal) {
  objLight = mixC(mixC(pal.light, PLAIN, 0.2), [1, 0.94, 0.84], pal.night).map(v => Math.round(v * 40) / 40);
  if (String(objLight) !== litAt) {
    litAt = String(objLight);
    litColors.clear();
  }
}
function lit(color) {
  if (color[0] !== '#') return color;
  if (!litColors.has(color)) litColors.set(color, css(hex(color).map((v, i) => Math.min(255, v * objLight[i]))));
  return litColors.get(color);
}

// a landmark's bitmap under that light, redone only when the light moves
const litArt = {};
function artNow(id) {
  if (litArt[id]?.at === litAt) return litArt[id].c;
  const src = art[id], c = litArt[id]?.c || document.createElement('canvas');
  c.width = src.width;                       // also clears it
  c.height = src.height;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = css(objLight.map(v => Math.min(255, v * 255)));
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(src, 0, 0);
  litArt[id] = { c, at: litAt };
  return c;
}

// Roadside trees, lit from the left. Each is [trunk height, blobs…]: a blob is
// an ellipse x, y, rx, ry, painted once in shade and once, smaller, in light.
const TREES = {
  cypress: { dark: '#22391f', lit: '#345630', trunk: 6, blobs: [[0, -52, 10, 47]] },
  poplar: { dark: '#48702f', lit: '#6b9443', trunk: 16, blobs: [[0, -66, 13, 54]] },
  pine: { dark: '#2f4d25', lit: '#4b7136', trunk: 34, blobs: [[0, -42, 29, 10], [-6, -47, 20, 9], [9, -48, 17, 8]] },
  oak: { dark: '#335627', lit: '#4f7a38', trunk: 16, blobs: [[-12, -30, 17, 15], [13, -31, 17, 14], [0, -44, 19, 16]] },
  olive: { dark: '#66754f', lit: '#93a077', trunk: 12, blobs: [[-8, -21, 13, 11], [9, -22, 13, 11], [0, -29, 12, 9]] },
  fir: { dark: '#1d3a26', lit: '#2f5636', trunk: 10 }
};

function drawTree(d, x, y, sc) {
  const t = TREES[d.tree];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc * d.h, sc * d.h);
  ctx.fillStyle = lit('#5a4326');
  ctx.fillRect(-2.5, -t.trunk, 5, t.trunk);
  if (t.blobs) {
    for (const [fill, dx, k] of [[t.dark, 0, 1], [t.lit, -0.22, 0.72]]) {
      ctx.fillStyle = lit(fill);
      ctx.beginPath();
      for (const [bx, by, rx, ry] of t.blobs) {
        ctx.moveTo(bx + rx * (dx + k), by);
        ctx.ellipse(bx + rx * dx, by - ry * (1 - k) * 0.3, rx * k, ry * k, 0, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  } else {                                   // a fir: three skirts
    for (const [fill, right] of [[t.dark, 1], [t.lit, 0.1]]) {
      ctx.fillStyle = lit(fill);
      ctx.beginPath();
      for (const [base, w, h] of [[-8, 22, 38], [-28, 17, 34], [-48, 12, 32]]) {
        ctx.moveTo(-w, base);
        ctx.lineTo(0, base - h);
        ctx.lineTo(w * right, base);
      }
      ctx.fill();
    }
  }
  ctx.restore();
}

// What grows on the verge, or stands on the beach, close enough to be seen:
// placed by GRAIN, so nothing to store and it stays put as we go by.
const TUFT_GAP = 34;
function drawVerge(hy, pal) {
  for (let i = Math.floor((s + CAR_AHEAD + 1000) / TUFT_GAP); i * TUFT_GAP > s + CAR_AHEAD - 40; i--) {
    const r = grain(i * 7), side = grain(i * 13) < 0.5 ? -1 : 1;
    const w = i * TUFT_GAP, z = w - s - CAR_AHEAD;
    if (z > pal.view) continue;
    const beach = side < 0 && seaAt(w);
    const f = Z_NEAR / (z + Z_NEAR);
    const off = roadHalf + KERB_W + (beach ? 20 + r * 24 : 5 + r * 26);
    const x = W / 2 + (centerAt(Math.round(w / ROW)) + side * off - carX) * f * LS;
    if (x < -40 || x > W + 40) continue;
    ctx.save();
    ctx.globalAlpha = pal.night > 0.02 ? 1 - pal.night * (1 - (0.1 + 0.9 * headlightAt(z))) : 1;
    ctx.translate(x, hy + f * (H - hy));
    ctx.scale(f, f);
    const kind = grain(i * 29);
    if (beach) {
      if (kind < 0.35) {                     // a beach umbrella
        ctx.fillStyle = lit('#e8e2cf');
        ctx.fillRect(-1, -30, 2, 30);
        ctx.fillStyle = lit(kind < 0.12 ? '#c62f1e' : kind < 0.24 ? '#2f6f9e' : '#d9a441');
        ctx.beginPath();
        ctx.arc(0, -26, 17, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = lit('#f3eedd');
        ctx.beginPath();
        ctx.moveTo(-6, -26);
        ctx.quadraticCurveTo(-5, -38, 0, -43);
        ctx.quadraticCurveTo(5, -38, 6, -26);
        ctx.fill();
      }
    } else if (kind < 0.06) {                // milestone
      ctx.fillStyle = lit('#e8e2cf');
      ctx.fillRect(-6, -20, 12, 20);
      ctx.fillStyle = lit('#c62f1e');
      ctx.beginPath();
      ctx.arc(0, -20, 6, Math.PI, 0);
      ctx.fill();
    } else {
      ctx.strokeStyle = lit(kind < 0.5 ? '#5f8f42' : '#33582a');
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let b = -2; b <= 2; b++) {
        ctx.moveTo(b * 2.5, 0);
        ctx.lineTo(b * 5, -9 - 5 * grain(i + b));
      }
      ctx.stroke();
      if (kind > 0.66) {                     // poppies or daisies in it
        ctx.fillStyle = lit(kind > 0.8 ? '#d23c22' : '#f3eedd');
        for (let b = -1; b <= 1; b++) {
          ctx.beginPath();
          ctx.arc(b * 8, -13 - 4 * grain(i * 3 + b), 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }
}

// rural farmhouse — ochre walls, terracotta roof, sometimes a campanile
function drawHouse(d, x, y, sc, nightAmt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc * (d.flip ? -1 : 1), sc);
  if (d.tower) {
    ctx.fillStyle = lit(d.wall);
    ctx.fillRect(34, -110, 24, 58);
    ctx.fillStyle = lit('#42341f');
    ctx.fillRect(40, -104, 12, 15);          // open bell arch
    ctx.fillStyle = lit('#9e4426');
    ctx.beginPath();
    ctx.moveTo(31, -110);
    ctx.lineTo(46, -124);
    ctx.lineTo(61, -110);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = lit(d.wall);
  ctx.fillRect(-55, -52, 110, 52);
  ctx.fillStyle = lit('#9e4426');
  ctx.beginPath();
  ctx.moveTo(-62, -52);
  ctx.lineTo(0, -84);
  ctx.lineTo(62, -52);
  ctx.closePath();
  ctx.fill();
  if (d.anas) {                              // white band and corners
    ctx.fillStyle = lit('#efe6cf');
    ctx.fillRect(-55, -52, 110, 6);
    ctx.fillRect(-55, -52, 5, 52);
    ctx.fillRect(50, -52, 5, 52);
  }
  ctx.fillStyle = lit('#42341f');
  ctx.fillRect(-9, -24, 18, 24);             // door
  // windows: dark by day, lamplit after dusk (kept bright through the
  // night dimming — ctx.restore() puts the caller's alpha back)
  if (nightAmt > 0.35) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255, 209, 106, 0.95)';
  }
  ctx.fillRect(-40, -42, 13, 13);
  ctx.fillRect(27, -42, 13, 13);
  ctx.restore();
}

// spectators bobbing behind a low barrier, a few waving the tricolore
function drawCrowd(d, x, y, sc) {
  const w = d.figs.length * 13;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.translate(-w / 2, 0);
  for (const g of d.figs) {
    const bob = Math.sin(runT * 7 + g.ph) * 2.2;
    ctx.fillStyle = lit(g.color);
    ctx.fillRect(g.dx - 4.5, -g.h + bob, 9, g.h - 5);
    ctx.fillStyle = lit('#dfb28a');
    ctx.beginPath();
    ctx.arc(g.dx, -g.h - 4 + bob, 4.4, 0, Math.PI * 2);
    ctx.fill();
    if (g.flag) {
      ctx.fillStyle = lit('#8a7a5a');
      ctx.fillRect(g.dx + 5, -g.h - 16 + bob, 1.6, 13);
      ctx.fillStyle = lit('#2e6b47');
      ctx.fillRect(g.dx + 6.6, -g.h - 16 + bob, 3.4, 6.5);
      ctx.fillStyle = lit('#e8e2cf');
      ctx.fillRect(g.dx + 10, -g.h - 16 + bob, 3.4, 6.5);
      ctx.fillStyle = lit('#c62f1e');
      ctx.fillRect(g.dx + 13.4, -g.h - 16 + bob, 3.4, 6.5);
    }
  }
  // the barrier rail in front of them
  ctx.fillStyle = lit('#b9b4a6');
  ctx.fillRect(-6, -9, w + 12, 3);
  ctx.fillStyle = lit('#8a8274');
  ctx.fillRect(-6, -6, 3, 6);
  ctx.fillRect(w + 3, -6, 3, 6);
  ctx.restore();
}

// an oil spill lying flat on the tarmac, foreshortened into an ellipse
function drawSpill(x, y, sc) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.fillStyle = 'rgba(14, 12, 10, 0.92)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 34, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();                            // lobes for an irregular edge
  ctx.ellipse(-18, -3, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(17, 3, 12, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // petrol sheen
  ctx.fillStyle = 'rgba(110, 120, 165, 0.35)';
  ctx.beginPath();
  ctx.ellipse(-5, -2, 13, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// the banner a town hangs over the road, tricolore at both ends
function drawGate(d, x, y, sc) {
  const half = (roadHalf + KERB_W + 8) * LS;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  ctx.fillStyle = lit('#5a4326');
  ctx.fillRect(-half - 3, -140, 6, 140);
  ctx.fillRect(half - 3, -140, 6, 140);
  ctx.fillStyle = lit('#e8e2cf');
  ctx.fillRect(-half, -140, half * 2, 40);
  ctx.fillStyle = lit('#2e6b47');
  ctx.fillRect(-half, -140, 26, 40);
  ctx.fillStyle = lit('#c62f1e');
  ctx.fillRect(half - 26, -140, 26, 40);
  ctx.fillStyle = lit('#211d14');
  ctx.font = '800 30px Fraunces, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(d.name.toUpperCase(), 0, -119);
  ctx.restore();
}

// Sky and ground are painted pixel by pixel into a buffer: a scanline is a
// couple of dozen flat spans, and filling memory is far cheaper than as many
// fillRect calls. Everything else is drawn over it afterwards.
let ground = null;        // { img, px, w, h } — the whole canvas, device pixels
let rowAt = 0;            // where the current scanline starts in px
let fog = 0, haze = [0, 0, 0], light = [1, 1, 1];
const PLAIN = [1, 1, 1];

function makeGround() {
  const w = canvas.width, h = canvas.height;
  const img = ctx.createImageData(w, h);
  ground = { img, px: new Uint32Array(img.data.buffer), w, h };
}

// a colour at brightness m, under the light of the hour, fading into the haze
function tone(c, m, by = light) {
  const u = m * (1 - fog);
  const r = Math.min(255, c[0] * by[0] * u + haze[0] * fog);
  const g = Math.min(255, c[1] * by[1] * u + haze[1] * fog);
  const b = Math.min(255, c[2] * by[2] * u + haze[2] * fog);
  return (255 << 24 | b << 16 | g << 8 | r) >>> 0;   // little-endian RGBA
}

// fill the scanline between two screen positions, whichever comes first
function span(x0, x1, color) {
  const a = clamp(Math.round(Math.min(x0, x1) * DPR), 0, ground.w);
  const b = clamp(Math.round(Math.max(x0, x1) * DPR), 0, ground.w);
  if (b > a) ground.px.fill(color, rowAt + a, rowAt + b);
}

// One side of the land on one scanline: field, crop rows, the hedge where the
// verge ends — or sand, foam and sea. from is the kerb's outer edge on
// screen, dir points away from the road, k is how much light there is.
function drawSide(p, from, dir, scale, worldS, k) {
  const end = dir < 0 ? 0 : W;
  const at = off => from + dir * off * scale;   // offset from the kerb, world px
  if ((end - at(p.sea ? 11 : p.edge)) * dir <= 0) return;   // all off screen
  const seed = dir < 0 ? 0 : 311;
  const wave = ripple(worldS / 21 + seed) - 0.5;

  if (p.sea) {
    const shore = shoreAt(worldS);
    span(at(11), at(shore), tone(SAND, k * (1 + wave * 0.08)));
    span(at(shore), end, tone(p.f.c, k * (1 + wave * 0.16 + (ripple(worldS / 160) - 0.5) * 0.12)));
    span(at(shore), at(shore + 5 + 5 * ripple(worldS / 30)), tone(FOAM, k));
    return;
  }
  let m = 1 + (ripple(worldS / 140 + seed) - 0.5) * 0.16 + wave * 0.14;
  // fine detail only where it can be seen
  if (p.f.furrows) m += (Math.floor(worldS / 12) & 1 ? 0.09 : -0.09) * clamp(scale * 2 - 0.25, 0, 1);
  const hedge = tone(p.f.c, k * 0.62);
  if (worldS - p.w0 < 7) {
    span(at(p.edge), end, hedge);
    return;
  }
  span(at(p.edge), end, tone(p.f.c, k * m));
  if (p.f.rows && scale > 0.16) {
    const crop = tone(p.f.rows, k * (1 + wave * 0.3));
    for (let o = p.edge + 14; o < p.edge + 420 && (end - at(o)) * dir > 0; o += 26) {
      span(at(o), at(o + 11), crop);
    }
  }
  span(at(p.edge), at(p.edge + 3), hedge);
}

// sky, then land and road scanline by scanline, far to near
function drawGround(hy, pal) {
  const { px, w, h, img } = ground;
  const top = Math.round(hy * DPR);
  const fMin = Z_NEAR / (pal.view + Z_NEAR);
  const thick = DPR > 2 ? 2 : 1;             // very dense screens: every other line
  let pl = fields[0].length - 1, pr = fields[1].length - 1;
  haze = pal.haze;
  light = pal.light;

  fog = 0;
  for (let row = 0; row < top; row++) {
    px.fill(tone(mixC(pal.skyTop, pal.skyBot, row / top), 1, PLAIN), row * w, (row + 1) * w);
  }
  for (let row = top; row < h; row += thick) {
    rowAt = row * w;
    const f = ((row + thick / 2) / DPR - hy) / (H - hy);   // (0, 1]
    if (f <= fMin) {
      // the haze where the road melts into the distance — at night the
      // shorter view distance makes this the wall of darkness ahead
      fog = 1;
      px.fill(tone(haze, 1), rowAt, rowAt + w * thick);
      continue;
    }
    const z = Z_NEAR / f - Z_NEAR;           // forward distance
    const worldS = s + CAR_AHEAD + z;
    const i = Math.floor(worldS / ROW), c0 = centerAt(i);
    const center = c0 + (centerAt(i + 1) - c0) * (worldS / ROW - i);
    const scale = f * LS;
    const xC = W / 2 + (center - carX) * scale;
    const half = roadHalf * scale;
    const kerbW = Math.max(1.5, KERB_W * scale);
    fog = clamp((z / pal.view - 0.4) / 0.6, 0, 1) ** 2 * 0.8;

    // at night only the headlight pool is lit; beyond it the road fades out
    const k = pal.night > 0.02
      ? 1 - pal.night * (1 - (0.12 + 0.88 * headlightAt(z)))
      : 1;

    // the verge, then the fields on either side of it
    span(0, W, tone(landAt(worldS).verge, k * (0.9 + 0.2 * ripple(worldS / 47))));
    while (pl > 0 && fields[0][pl].w0 > worldS) pl--;
    while (pr > 0 && fields[1][pr].w0 > worldS) pr--;
    drawSide(fields[0][pl], xC - half - kerbW, -1, scale, worldS, k);
    drawSide(fields[1][pr], xC + half + kerbW, 1, scale, worldS, k);
    // kerbs, alternating red / cream, and the tarmac between them
    span(xC - half - kerbW, xC + half + kerbW,
      tone((Math.floor(worldS / 45) & 1) ? pal.kerbA : pal.kerbB, k, PLAIN));
    span(xC - half, xC + half, tone(pal.tarmac, k, PLAIN));
    // centreline dashes
    if (worldS % 70 < 35) {
      const cw = Math.max(1.5, 5 * scale);
      span(xC - cw / 2, xC + cw / 2, tone(mixC(pal.tarmac, pal.kerbB, 0.6), k, PLAIN));
    }
    if (thick > 1 && row + 1 < h) px.copyWithin(rowAt + w, rowAt, rowAt + w);
  }
  ctx.putImageData(img, 0, 0);
}

function drawFrame() {
  const hy = horizonY();
  const km = skyDist / 1000;
  const pal = palette(km);
  const nightAmt = pal.night;
  setObjLight(pal);
  drawGround(hy, pal);
  drawSky(hy, pal, sunPos(km));
  // the view swings with the road: this is what makes a bend feel like one
  const i = Math.floor(carW() / ROW), t = carW() / ROW - i;
  const swing = n => centerAt(n + 40) - centerAt(n);
  const heading = (swing(i) + (swing(i + 1) - swing(i)) * t) / (40 * ROW);
  const scroll = heading * 170 + carX * 0.12 + dist * 0.02;
  drawClouds(ctx, W, hy, pal, scroll, runT);
  const foot = hy + Z_NEAR / (pal.view + Z_NEAR) * (H - hy) + 1;
  drawHills(ctx, W, hy, foot, pal, raceKm(carW()), scroll);
  drawVerge(hy, pal);

  // scenery, traffic and our own car in one far-to-near painter's pass, so
  // a near tree occludes a distant car and whoever we pass slides by in
  // front of us; the oil lies flat, under everything. At night it all emerges
  // from the dark together, taillights and lit windows first
  const items = [
    ...spills,
    ...[...scenery, ...sights, ...gates, ...traffic, { kind: 'us', w: carW() }].sort((a, b) => b.w - a.w)
  ];
  for (const it of items) {
    if (it.kind === 'us') { drawOwnCar(nightAmt); continue; }
    const z = it.w - s - CAR_AHEAD;
    if (z < Z_GONE || z > (it.kind === 'sight' ? SIGHT_FAR : pal.view)) continue;
    if (it.kind === 'sight' && !(it.side && art[it.art])) continue;
    const f = Z_NEAR / (z + Z_NEAR);
    const y = hy + f * (H - hy);
    const wx = it.kind === 'car' || it.kind === 'oil' ? laneX(it)
      : it.kind === 'gate' ? centerAt(Math.round(it.w / ROW))
      : sceneryX(it);
    const x = W / 2 + (wx - carX) * f * LS;
    if (nightAmt > 0.02) {
      ctx.globalAlpha = 1 - nightAmt * (1 - (0.16 + 0.84 * headlightAt(z)));
    }
    if (it.kind === 'car') drawCar(ctx, x, y, f, it, 0, nightAmt, lit);
    else if (it.kind === 'oil') drawSpill(x, y, f);
    else if (it.kind === 'tree') drawTree(it, x, y, f);
    else if (it.kind === 'house') drawHouse(it, x, y, f, nightAmt);
    else if (it.kind === 'sight') {
      // fading in from the haze; floodlit at night, so seen beyond the headlights
      ctx.globalAlpha = clamp((SIGHT_FAR - z) / 300, 0, 1) *
        (1 - nightAmt * (1 - clamp((1500 - z) / 500, 0, 1)));
      const c = artNow(it.art);
      ctx.drawImage(c, x - c.width * f / 2, y - c.height * f, c.width * f, c.height * f);
    }
    else if (it.kind === 'gate') {
      // floodlit at night, fading in at the edge of the dark
      ctx.globalAlpha = clamp((pal.view - z) / 250, 0, 1);
      drawGate(it, x, y, f);
    }
    else drawCrowd(it, x, y, f);
    ctx.globalAlpha = 1;
  }
}

// our car: tail out and fishtailing on oil, otherwise leaning into the steering
function drawOwnCar(nightAmt) {
  const lean = slipT > 0
    ? slideDir * 0.22 + Math.sin(slipT * 18) * 0.12
    : clamp(carVX * 0.0004, -0.18, 0.18);
  const braking = brakePedal || (steerL && steerR);
  drawCar(ctx, W / 2, H - CAR_UP, 1, PLAYER, lean, braking ? 1 : nightAmt * 0.8, lit);
}

// --- Dashboard ------------------------------------------------------------------

function buildSpeedo() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.getElementById('speedo');
  const put = (name, attrs, text) => {
    const n = document.createElementNS(NS, name);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text) n.textContent = text;
    svg.appendChild(n);
    return n;
  };
  put('circle', { cx: 50, cy: 46, r: 40, fill: '#ece5cf', stroke: '#9c7c2e', 'stroke-width': 3 });
  for (let v = 0; v <= 300; v += 15) {
    const a = (-120 + (v / 300) * 240) * Math.PI / 180;
    const major = v % 60 === 0;
    const r1 = major ? 30 : 33;
    put('line', {
      x1: 50 + r1 * Math.sin(a), y1: 46 - r1 * Math.cos(a),
      x2: 50 + 36 * Math.sin(a), y2: 46 - 36 * Math.cos(a),
      stroke: '#211d14', 'stroke-width': major ? 2 : 1
    });
    if (major) {
      put('text', {
        x: 50 + 23 * Math.sin(a), y: 46 - 23 * Math.cos(a) + 2.6,
        'text-anchor': 'middle', 'font-size': 7.5,
        'font-family': 'Georgia, serif', fill: '#211d14'
      }, String(v));
    }
  }
  put('text', {
    x: 50, y: 68, 'text-anchor': 'middle', 'font-size': 6,
    'font-style': 'italic', 'font-family': 'Georgia, serif', fill: '#6e6753'
  }, 'km/h');
  needleEl = put('line', {
    x1: 50, y1: 46, x2: 50, y2: 15,
    stroke: '#c62f1e', 'stroke-width': 2.5, 'stroke-linecap': 'round'
  });
  put('circle', { cx: 50, cy: 46, r: 3.4, fill: '#9c7c2e' });
}

function updateDash() {
  const kmh = phase === 'run' ? clamp(speed * M_PER_PX * 3.6, 0, 300) : 0;
  needleEl.setAttribute('transform', `rotate(${-120 + (kmh / 300) * 240} 50 46)`);
  odoEl.textContent = (dist / 1000).toFixed(1).padStart(6, '0');
  brakeFillEl.style.width = `${(brakeHeat * 100).toFixed(1)}%`;
  brakeGaugeEl.classList.toggle('is-fade', brakeFade);
  nextTownEl.textContent = `${townAt(towns)} · ${((townDist(towns) - dist) / 1000).toFixed(1)} km`;
  nextTownEl.hidden = phase === 'ready';
  pauseBtn.hidden = phase !== 'run';
}

// --- Sound and vibration ---------------------------------------------------------
// The engine is a real one, a loop cut from a recording of a 1939 BMW 328
// Mille Miglia (credits in the page footer); the rest is synthesised. Off
// until asked for; the choice is remembered. Browsers only let audio start
// from a tap or a key.

const AudioCtx = window.AudioContext || window.webkitAudioContext;
const GEARS = [0, 85, 130, 168, 205, 245, 310];  // km/h at which each gear runs out
let soundOn = load(SOUND_KEY) === '1';
let audio = null;         // { ac, out, tone, engine, wind, skid, loop, motor }
let gear = 1, shiftAt = -1;

function wakeAudio() {
  if (!soundOn || !AudioCtx) return;
  if (!audio) {
    const ac = new AudioCtx();
    const out = ac.createDynamicsCompressor();
    out.connect(ac.destination);
    const silent = () => { const g = ac.createGain(); g.gain.value = 0; g.connect(out); return g; };
    const filter = (type, freq, q, to) => {
      const f = ac.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      f.connect(to);
      return f;
    };
    const engine = silent(), wind = silent(), skid = silent();
    const tone = filter('lowpass', 3000, 0.5, engine);

    // one stretch of noise feeds both the wind and the sliding tyres
    const noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const hiss = ac.createBufferSource();
    hiss.buffer = noise;
    hiss.loop = true;
    hiss.connect(filter('lowpass', 420, 0.3, wind));
    hiss.connect(filter('bandpass', 1150, 5, skid));
    hiss.start();

    audio = { ac, out, tone, engine, wind, skid, noise, loop: null, motor: null };
    fetch('sounds/engine.wav')
      .then(res => res.arrayBuffer())
      .then(raw => new Promise((ok, no) => ac.decodeAudioData(raw, ok, no)))
      .then(buf => {
        const src = ac.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.connect(tone);
        src.start();
        audio.loop = buf;
        audio.motor = src;
      })
      .catch(() => { /* offline before it was ever cached: no engine, no harm */ });
  }
  if (audio.ac.state !== 'running') audio.ac.resume().catch(() => {});
}

// Revs climb through each gear and drop at the change up; the driver eases
// off in the bends and gets back on the throttle on the way out.
function engineSound() {
  if (!audio || !soundOn) return;
  const kmh = speed * M_PER_PX * 3.6;
  const was = gear;
  while (gear < GEARS.length - 1 && kmh > GEARS[gear]) gear++;
  while (gear > 1 && kmh < GEARS[gear - 1] * 0.9) gear--;
  if (gear !== was) shiftAt = runT;
  const lo = GEARS[gear - 1] * 0.9;
  const revs = clamp((kmh - lo) / (GEARS[gear] - lo), 0, 1);
  const i = Math.round(carW() / ROW);
  const bend = clamp(Math.abs(centerAt(i + 10) - 2 * centerAt(i) + centerAt(i - 10)) / 2.6, 0, 1);
  const braking = brakePedal || (steerL && steerR);
  const throttle = braking || runT - shiftAt < 0.14 ? 0.35 : 1 - 0.4 * bend;

  const { ac, tone, engine, wind, skid, motor } = audio;
  const t = ac.currentTime;
  if (motor) {
    const wobble = 1 + 0.008 * Math.sin(runT * 7.3) + 0.006 * Math.sin(runT * 17.9);
    const spin = slipT > 0 ? 1.18 : 1;       // no grip: the wheels race
    motor.playbackRate.setTargetAtTime(
      (0.84 + 0.5 * revs) * (0.93 + 0.07 * throttle) * wobble * spin, t, 0.07);
  }
  tone.frequency.setTargetAtTime(700 + throttle * (1800 + 3500 * revs), t, 0.08);
  engine.gain.setTargetAtTime(0.16 + 0.3 * throttle, t, 0.06);
  wind.gain.setTargetAtTime(0.16 * (kmh / 300) ** 2, t, 0.2);
  skid.gain.setTargetAtTime(slipT > 0 ? 0.5 : 0, t, 0.04);
}

function hushEngine() {
  if (!audio) return;
  for (const g of [audio.engine, audio.wind, audio.skid]) {
    g.gain.setTargetAtTime(0, audio.ac.currentTime, 0.03);
  }
}

// a car we overtake: its engine swells and falls away on that side
function passSound(side) {
  if (!audio || !soundOn || !audio.loop) return;
  const { ac, out, loop } = audio, t = ac.currentTime, len = 0.7;
  const src = ac.createBufferSource(), vol = ac.createGain();
  src.buffer = loop;
  src.playbackRate.setValueAtTime(1.12, t);
  src.playbackRate.linearRampToValueAtTime(0.72, t + len);
  vol.gain.setValueAtTime(0.001, t);
  vol.gain.exponentialRampToValueAtTime(0.4, t + 0.14);
  vol.gain.exponentialRampToValueAtTime(0.001, t + len);
  src.connect(vol);
  if (ac.createStereoPanner) {
    const pan = ac.createStereoPanner();
    pan.pan.value = side * 0.8;
    vol.connect(pan).connect(out);
  } else {
    vol.connect(out);
  }
  src.start(t, Math.random() * 2);
  src.stop(t + len);
}

function crashSound() {
  if (!audio || !soundOn) return;
  const { ac, out, noise } = audio, t = ac.currentTime, len = 0.7;
  const src = ac.createBufferSource();
  src.buffer = noise;
  const low = ac.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.setValueAtTime(2400, t);
  low.frequency.exponentialRampToValueAtTime(120, t + len);
  const vol = ac.createGain();
  vol.gain.setValueAtTime(0.4, t);
  vol.gain.exponentialRampToValueAtTime(0.001, t + len);
  src.connect(low).connect(vol).connect(out);
  src.start(t);
  src.stop(t + len);
}

// two bell notes when a town goes by
function townSound() {
  if (!audio || !soundOn) return;
  const { ac, out } = audio;
  [784, 1047].forEach((freq, i) => {
    const t = ac.currentTime + i * 0.13;
    const osc = ac.createOscillator(), vol = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    vol.gain.setValueAtTime(0.14, t);
    vol.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    osc.connect(vol).connect(out);
    osc.start(t);
    osc.stop(t + 0.5);
  });
}

// no-op where there is no motor or no support (iPhone, desktop)
function buzz(pattern) {
  if (navigator.vibrate) navigator.vibrate(pattern);
}

function syncSoundBtn() {
  soundBtn.hidden = !AudioCtx;
  soundBtn.setAttribute('aria-pressed', String(soundOn));
}

// --- Game flow ---------------------------------------------------------------

function reset() {
  cancelAnimationFrame(raf);
  phase = 'ready';
  s = 0; runT = 0; dist = 0; skyDist = 0;
  speed = 200;
  worldW = W;
  roadHalf = clamp(W * 0.22, 64, 100);
  rows = []; baseIdx = 0;
  fields = [[], []];
  genCenter = worldW / 2; genHeading = 0;
  curv = 0; targetCurv = 0; curvRun = 600;   // opening straight
  carX = worldW / 2; carVX = 0;
  traffic = []; spills = []; slipT = 0;
  gates = []; sights = []; towns = 0; gatesUp = 0;
  gear = 1; shiftAt = -1;
  hint(0);
  brakeHeat = 0; brakeFade = false;
  nextSpawnS = 1600;
  steerL = false; steerR = false; brakePedal = false;
  ensureRows();
  ensureFields();
  // dress the opening stretch so the start line isn't an empty plain
  scenery = []; nextSceneryS = 0;
  for (let w = 400; w < Z_MAX + 100; w += 100 + Math.random() * 240) {
    spawnSceneryAt(w);
  }
  drawFrame();
  updateDash();
  const best = loadBest();
  const n = townsPassed(best);
  overlayTitle.textContent = 'Mille Miglia';
  overlaySub.textContent = (best
    ? `Personal best: ${(best / 1000).toFixed(1)} km${n ? `, past ${townAt(n - 1)}` : ''} · `
    : '') + 'Tap to drive';
  overlay.hidden = false;
}

function saveBest() {
  if (dist > loadBest()) save(BEST_KEY, String(Math.round(dist)));
}

// a word over the sky for a couple of seconds
function say(text, small = '') {
  toastEl.textContent = text;
  if (small) {
    const line = document.createElement('small');
    line.textContent = small;
    toastEl.append(line);
  }
  toastEl.classList.remove('is-on');
  void toastEl.offsetWidth;                  // restart the animation
  toastEl.classList.add('is-on');
}

// light up the button to press: -1 left, 1 right, 0 none
function hint(dir) {
  btnL.classList.toggle('is-hint', dir < 0);
  btnR.classList.toggle('is-hint', dir > 0);
}

// a banner goes by overhead
function arrive(n) {
  const lapDone = (n + 1) % ROUTE.length === 0;
  if (lapDone) say('🏁 Brescia!', '1000 Miglia complete');
  else say(townAt(n), stopAt(n).place);
  townSound();
  buzz(lapDone ? [60, 60, 60, 60, 160] : 40);
}

function crash(reason) {
  phase = 'crash';
  crashAt = performance.now();
  cancelAnimationFrame(raf);
  saveBest();
  const what = reason === 'traffic' ? 'Into a backmarker'
    : reason === 'oil' ? 'Slipped on the oil'
    : 'Off the road';
  const lap = lapOf(towns);
  overlayTitle.textContent = `💥 ${what} after ${towns ? townAt(towns - 1) : 'Brescia'}!`;
  overlaySub.textContent = `${(dist / 1000).toFixed(1)} km` + (lap > 1 ? `, lap ${lap}` : '') +
    (dist > bestBefore ? ' — ★ new personal best!' : '') + ' · Tap to drive again';
  toastEl.classList.remove('is-on');
  hint(0);
  hushEngine();
  crashSound();
  buzz([140, 50, 90]);
  updateDash();
  overlay.hidden = false;
}

// also what happens when the page loses focus: let go of every control, as
// the key or finger may be lifted where we can't see it
function pause() {
  steerL = false; steerR = false; brakePedal = false;
  if (phase !== 'run') return;
  phase = 'pause';
  cancelAnimationFrame(raf);
  saveBest();                                // the player may not come back
  hushEngine();
  overlayTitle.textContent = 'Paused';
  overlaySub.textContent = `${(dist / 1000).toFixed(1)} km · Tap to continue`;
  updateDash();
  overlay.hidden = false;
}

function frame(t) {
  // Firefox may stamp the first frame with the start of the tick the tap
  // landed in, i.e. before start()'s performance.now(); a negative dt would
  // push skyDist below zero and palette() off the start of SKY_KEYS
  const dt = clamp((t - lastT) / 1000, 0, 0.05);
  lastT = t;
  warm = Math.min(1, warm + dt / 1.2);
  step(dt * warm * (slipT > 0 ? 0.7 : 1));   // a slide plays a little slower
  if (phase === 'run') {     // step() may have crashed us
    drawFrame();
    updateDash();
    engineSound();
    raf = requestAnimationFrame(frame);
  }
}

function run() {
  phase = 'run';
  overlay.hidden = true;
  wakeAudio();
  lastT = performance.now();
  raf = requestAnimationFrame(frame);
}

function start() {
  reset();
  bestBefore = loadBest();
  warm = 1;
  run();
}

// a tap anywhere on the controls: drive, drive again, or carry on
function go() {
  if (phase === 'pause') {
    warm = 0.15;
    run();
  } else if (phase === 'ready' || performance.now() - crashAt > RESTART_MS) {
    start();
  }
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = Math.round(rect.width), h = Math.round(rect.height);
  // phones also fire this when only the address bar slides away
  if (!w || !h || (w === W && h === H && dpr === DPR)) return;
  W = w; H = h; DPR = dpr;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const hy = horizonY();
  makeGround();
  carZ = Z_NEAR * (H - hy) / (H - CAR_UP - hy) - Z_NEAR;
  stars = Array.from({ length: 36 }, () => ({
    x: Math.random() * W,
    y: Math.random() * horizonY() * 0.9,
    r: Math.random() < 0.2 ? 1.4 : 0.8
  }));
  if (phase === 'ready') {
    reset();
  } else {                   // the run survives, waiting for a tap
    pause();
    drawFrame();
  }
}

// --- Input --------------------------------------------------------------------

function bindSteer(btn, set) {
  btn.addEventListener('pointerdown', e => {
    e.preventDefault();
    try { btn.setPointerCapture(e.pointerId); } catch { /* stale pointer */ }
    if (phase !== 'run') go();
    set(true);
  });
  ['pointerup', 'pointercancel'].forEach(ev =>
    btn.addEventListener(ev, () => set(false)));
  // iOS: holding the button counts as a long press otherwise
  btn.addEventListener('contextmenu', e => e.preventDefault());
}

bindSteer(btnL, v => { steerL = v; });
bindSteer(btnR, v => { steerR = v; });
// the dash doubles as the brake pedal: hold it to brake
bindSteer(dashEl, v => { brakePedal = v; });

overlay.addEventListener('pointerdown', e => {
  e.preventDefault();
  go();
});

pauseBtn.addEventListener('click', pause);
soundBtn.addEventListener('click', e => {
  soundOn = !soundOn;
  save(SOUND_KEY, soundOn ? '1' : '0');
  syncSoundBtn();
  if (soundOn) wakeAudio(); else hushEngine();
  if (e.detail) soundBtn.blur();             // clicked, not tabbed to: free the space bar
});

window.addEventListener('keydown', e => {
  const running = phase === 'run';
  if (e.key === 'ArrowLeft') { steerL = true; e.preventDefault(); }
  else if (e.key === 'ArrowRight') { steerR = true; e.preventDefault(); }
  else if (running && (e.key === ' ' || e.key === 'ArrowDown')) { brakePedal = true; e.preventDefault(); }
  else if (running && e.key === 'ArrowUp') e.preventDefault();
  else if (running && (e.key === 'p' || e.key === 'Escape')) pause();
  else if (!running && (e.key === ' ' || e.key === 'Enter')) {
    if (e.target.closest?.('a, .drive-tool')) return;   // leave links and buttons alone
    e.preventDefault();
    if (!e.repeat) go();                     // a brake still held down is not a restart
  }
});
window.addEventListener('keyup', e => {
  if (e.key === 'ArrowLeft') steerL = false;
  if (e.key === 'ArrowRight') steerR = false;
  if (e.key === ' ' || e.key === 'ArrowDown') {
    brakePedal = false;
    if (phase === 'run') e.preventDefault();
  }
});

window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  pause();
  if (audio) audio.ac.suspend();             // run() wakes it up again
});
window.addEventListener('resize', resize);
// on touch screens lifting the finger is what allows audio, not the first touch
window.addEventListener('pointerup', () => { if (phase === 'run') wakeAudio(); });

initShell('more');
buildSpeedo();
syncSoundBtn();
resize();
