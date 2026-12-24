/* Mille Miglia: the cars, seen from behind.
   Each model is a list of layers drawn bottom to top, [fill, svg path], on a
   grid where the player's car is 80 wide and the wheels touch down at y = 18.
   Fills: B body, D body in shadow, L body in the light, G glass; anything
   else is a plain CSS colour. A path starting with '|' is drawn mirrored too. */

const TYRE = '#181510';
const CHROME = '#c9c6bb';
const DARK = '#14110b';

const RAW = {
  // open two-seater, headrest fairing behind the driver — the player's car
  barchetta: {
    half: 40,
    layers: [
      [TYRE, '|M-40 0Q-40 -4 -37 -4H-27V18H-37Q-40 18 -40 14z'],
      [DARK, 'M-28 6H28V15H-28z'],
      ['rgba(205,222,228,0.55)', 'M-24 -12Q-20 -23 0 -23Q20 -23 24 -12z'],
      ['D', 'M-25 -13Q0 -17 25 -13V-6H-25z'],
      ['B', 'M-38 7C-40 -5 -37 -15 -28 -15C-20 -15 -17 -10 -11 -10H11C17 -10 20 -15 28 -15C37 -15 40 -5 38 7C38 12 34 13 29 13H-29C-34 13 -38 12 -38 7z'],
      ['L', '|M-35 -6C-34 -12 -31 -13.5 -27 -13.5C-23 -13.5 -21 -11 -19 -9C-25 -11 -31 -10 -35 -6z'],
      ['D', 'M-37 9Q0 13 37 9Q36 13 29 13H-29Q-36 13 -37 9z'],
      ['B', 'M1 -8C2 -21 5 -26 11 -26C17 -26 20 -21 21 -8z'],
      ['D', 'M13 -26C18 -25 20 -20 21 -8H15C16 -17 15 -23 13 -26z'],
      [CHROME, 'M-3 -6a2.6 2.6 0 1 0 -5.2 0a2.6 2.6 0 1 0 5.2 0z'],
      [CHROME, 'M-24 12h7v4h-7zM-15 12h7v4h-7z'],
      [DARK, 'M-23 13h5v2h-5zM-14 13h5v2h-5z']
    ],
    heads: [[11, -29, 6]], lamps: [[31, -2, 3]], disc: [-19, 1.5, 8.5]
  },
  // the egg on wheels: slowest of all, and it did run the race
  isetta: {
    half: 27,
    layers: [
      [TYRE, '|M-20 4h11v14h-11z'],
      ['B', 'M-26 9C-29 -8 -25 -15 -23 -17H23C25 -15 29 -8 26 9C23 14 -23 14 -26 9z'],
      ['D', 'M-26 7Q0 12 26 7Q25 13 0 13Q-25 13 -26 7z'],
      ['#e8e2cf', 'M-23 -17C-21 -36 -13 -42 0 -42C13 -42 21 -36 23 -17z'],
      ['G', 'M-17 -20C-16 -32 -10 -37 0 -37C10 -37 16 -32 17 -20z'],
      [CHROME, 'M-25 -18.5h50v2.6h-50zM-22 9h44v2.4h-44z'],
      ['D', 'M10 -9h10v1.6h-10zM10 -5.5h10v1.6h-10zM10 -2h10v1.6h-10z']
    ],
    lamps: [[22, 4, 2.4]], disc: [-7, -4, 9]
  },
  // little humpback saloon with separate wings
  topolino: {
    half: 33,
    layers: [
      [TYRE, '|M-33 3h11v15h-11z'],
      [DARK, 'M-22 8H22V14H-22z'],
      ['D', '|M-35 10C-36 -4 -31 -10 -24 -10L-14 11z'],
      ['B', 'M-23 12C-26 -6 -22 -17 -19 -21H19C22 -17 26 -6 23 12z'],
      ['B', 'M-20 -19C-19 -33 -11 -37 0 -37C11 -37 19 -33 20 -19z'],
      ['L', 'M-14 -31C-10 -35 -5 -36 0 -36C5 -36 9 -35 12 -33C4 -34 -6 -34 -14 -31z'],
      ['G', 'M-13 -20C-13 -28 -8 -31 -1 -31V-20zM13 -20C13 -28 8 -31 1 -31V-20z'],
      ['D', 'M-15 -14h30v1.4h-30z'],
      [CHROME, 'M-31 9h62v3h-62z']
    ],
    lamps: [[29, 0, 2.6]], disc: [0, -2, 9]
  },
  // the family saloon
  berlina: {
    half: 37,
    layers: [
      [TYRE, '|M-35 4h12v14h-12z'],
      ['B', 'M-29 -13C-26 -30 -21 -36 -13 -37H13C21 -36 26 -30 29 -13z'],
      ['L', 'M-18 -33Q-15 -36 -12 -36H12Q15 -36 18 -33Q0 -35 -18 -33z'],
      ['G', 'M-21 -17C-19 -28 -16 -32 -11 -32H11C16 -32 19 -28 21 -17z'],
      ['B', 'M-37 9C-39 -7 -36 -14 -30 -15H30C36 -14 39 -7 37 9C36 13 -36 13 -37 9z'],
      ['L', 'M-33 -11Q-31 -14 -27 -14H27Q31 -14 33 -11Q0 -13 -33 -11z'],
      ['D', 'M-22 -11h1.6V6h40.8V-11h1.6V7.6h-44z'],
      ['D', 'M-37 6Q0 9 37 6Q37 12.5 0 12.5Q-37 12.5 -37 6z'],
      [CHROME, 'M-37 7.5h74v3.4h-74zM-17 6h3v6h-3zM14 6h3v6h-3z']
    ],
    lamps: [[31, -4, 3]], disc: [0, -3, 8.5]
  },
  // fastback with the engine in the tail
  coupe: {
    half: 39,
    layers: [
      [TYRE, '|M-37 4h12v14h-12z'],
      ['B', 'M-38 8C-40 -5 -36 -13 -28 -14C-24 -16 -21 -22 -17 -27C-12 -32 12 -32 17 -27C21 -22 24 -16 28 -14C36 -13 40 -5 38 8C37 13 -37 13 -38 8z'],
      ['L', '|M-35 -5C-34 -10 -31 -12 -27 -12C-24 -12 -23 -10 -22 -7C-26 -10 -31 -9 -35 -5z'],
      ['G', 'M-15 -17C-13 -25 -10 -27.5 -6 -27.5H6C10 -27.5 13 -25 15 -17z'],
      [DARK, 'M-9 -13h18v1.5h-18zM-9 -10.5h18v1.5h-18zM-9 -8h18v1.5h-18z'],
      ['D', 'M-38 6Q0 10 38 6Q37 13 0 13Q-37 13 -38 6z'],
      [CHROME, 'M-35 8h70v2.8h-70z']
    ],
    lamps: [[31, -1, 2.8]], disc: [-17, 0, 8]
  }
};

const MODELS = Object.fromEntries(Object.entries(RAW).map(([name, m]) => [name, {
  ...m,
  layers: m.layers.map(([fill, d]) => ({
    fill, mirror: d[0] === '|', path: new Path2D(d.replace('|', ''))
  }))
}]));

// Who we meet on the road. pace is their speed as a share of ours; race
// numbers were the start time, slowest cars first, so 722 left at 7.22.
export const TRAFFIC = [
  { model: 'isetta', pace: [0.48, 0.55], nums: [1, 40], colors: ['#c8543a', '#6f9fb8', '#8fae7c'] },
  { model: 'topolino', pace: [0.5, 0.58], nums: [41, 59], colors: ['#5f7f8c', '#8c8a6a', '#7a3b33'] },
  { model: 'berlina', pace: [0.54, 0.62], nums: [200, 359], colors: ['#2f5a9e', '#4a4a48', '#8a9a8c', '#7d6a4a'] },
  { model: 'coupe', pace: [0.6, 0.68], nums: [400, 459], colors: ['#b9b4a6', '#2e6b47', '#d9a441'] },
  { model: 'barchetta', pace: [0.63, 0.7], nums: [600, 659], colors: ['#2f5a9e', '#b9b4a6', '#2e6b47', '#e0b23c'] }
];

// "7:28": Taruffi's red Ferrari, last away from Brescia with everyone to catch
export const PLAYER = { model: 'barchetta', color: '#c62f1e', num: 728 };

const mix = (hex, to, t) => {
  const v = i => parseInt(hex.slice(i, i + 2), 16);
  return '#' + [v(1), v(3), v(5)].map(c => Math.round(c + (to - c) * t).toString(16).padStart(2, '0')).join('');
};
const paints = new Map();
function paint(color) {
  if (!paints.has(color)) paints.set(color, { B: color, D: mix(color, 0, 0.34), L: mix(color, 255, 0.4), G: '#33424a' });
  return paints.get(color);
}

// lean rolls the body over its wheels; lamps goes from 0 (off) to 1; lit turns
// a '#rrggbb' into its colour under the light of the hour
export function drawCar(ctx, x, y, sc, car, lean = 0, lamps = 0, lit = c => c) {
  const m = MODELS[car.model], tint = paint(car.color);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);

  ctx.fillStyle = 'rgba(12, 10, 6, 0.34)';   // shadow on the road
  ctx.beginPath();
  ctx.ellipse(0, 17, m.half + 5, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(lean);
  for (const { fill, path, mirror } of m.layers) {
    ctx.fillStyle = lit(tint[fill] || fill);
    ctx.fill(path);
    if (mirror) {
      ctx.scale(-1, 1);
      ctx.fill(path);
      ctx.scale(-1, 1);
    }
  }
  if (m.heads) {
    for (const [hx, hy, r] of m.heads) {     // gold helmet, goggle strap
      ctx.fillStyle = lit('#d9a441');
      ctx.beginPath();
      ctx.arc(hx, hy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = DARK;
      ctx.fillRect(hx - r + 0.6, hy - 1, r * 2 - 1.2, 2);
    }
  }
  // race number
  const [dx, dy, dr] = m.disc;
  ctx.fillStyle = lit('#f3eedd');
  ctx.beginPath();
  ctx.arc(dx, dy, dr, 0, Math.PI * 2);
  ctx.fill();
  if (sc > 0.3) {
    ctx.fillStyle = DARK;
    ctx.font = '800 8.5px Fraunces, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(car.num, dx, dy + 0.6);
  }
  // tail lamps: dull red glass, burning at full strength even when the body
  // has faded into the dark (ctx.restore() puts the caller's alpha back)
  for (const [lx, ly, r] of m.lamps) {
    for (const side of [-lx, lx]) {
      ctx.fillStyle = lit('#6e1a10');
      ctx.beginPath();
      ctx.arc(side, ly, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (lamps > 0.02) {
    ctx.globalAlpha = 1;
    for (const [lx, ly, r] of m.lamps) {
      for (const side of [-lx, lx]) {
        for (const [grow, a] of [[2.6, 0.22], [1, 0.95]]) {
          ctx.fillStyle = `rgba(255, 78, 36, ${(a * lamps).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(side, ly, r * grow, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  ctx.restore();
}
