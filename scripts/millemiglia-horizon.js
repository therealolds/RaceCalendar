/* Mille Miglia: what stands behind the road — clouds and the skyline.
   The skyline follows the real route: the Alps to the north on the way out,
   the Apennines inland of the Adriatic, the Gran Sasso, the hills of Tuscany,
   the Futa, and the Alps again ahead of Brescia. */

export const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const mixC = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const css = c => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

const clamp01 = v => Math.min(1, Math.max(0, v));
const ease = t => t * t * (3 - 2 * t);

// one random strip, read straight for jagged rock or eased for soft hills
const GRAIN = Float32Array.from({ length: 512 }, () => Math.random());
const grain = i => GRAIN[i & 511];
const jag = x => { const i = Math.floor(x); return grain(i) + (grain(i + 1) - grain(i)) * (x - i); };
const soft = x => { const i = Math.floor(x); return grain(i) + (grain(i + 1) - grain(i)) * ease(x - i); };

// far to near. shape: ridge height 0..1 along the skyline; fog: how much it
// dissolves into the air; pace: how fast it slides as the road turns
const RANGES = {
  alps: {
    color: hex('#7d92b4'), fog: 0.42, pace: 1, snow: 0.46,
    shape: u => 0.3 + 0.42 * jag(u / 58) + 0.2 * jag(u / 21 + 90) + 0.08 * jag(u / 8)
  },
  massif: {
    color: hex('#74859b'), fog: 0.34, pace: 1.05, snow: 0.55,
    shape: u => 0.16 + 0.6 * jag(u / 105 + 200) + 0.17 * jag(u / 33) + 0.07 * jag(u / 10 + 40)
  },
  apennines: {
    color: hex('#66857f'), fog: 0.32, pace: 1.12,
    shape: u => 0.25 + 0.5 * soft(u / 84 + 300) + 0.2 * soft(u / 31) + 0.05 * jag(u / 9)
  },
  hills: {
    color: hex('#6c8c52'), fog: 0.16, pace: 1.3,
    shape: u => 0.2 + 0.6 * soft(u / 104 + 400) + 0.2 * soft(u / 43 + 60)
  }
};

// Height of each range at the left and right edge of the view, px on a tall
// phone; `to` in km from Brescia, as for the land.
const SKYLINE = [
  { to: 230, alps: [58, 26] },
  { to: 345, alps: [18, 0] },
  { to: 640, apennines: [0, 34], hills: [0, 18] },    // the sea is on the left
  { to: 815, massif: [66, 92], apennines: [36, 30] },
  { to: 1180, apennines: [20, 26], hills: [36, 40], cypresses: 1 },
  { to: 1275, apennines: [54, 62], hills: [30, 26] },
  { to: 1430, apennines: [36, 0] },                   // Via Emilia, heading back
  { to: 1597, alps: [16, 54] }
];
const BLEND_KM = 45;
const FLAT = [0, 0];

function skylineAt(km) {
  const i = Math.max(0, SKYLINE.findIndex(p => km < p.to));
  const a = SKYLINE[i], b = SKYLINE[(i + 1) % SKYLINE.length];
  const t = ease(clamp01((km - a.to + BLEND_KM) / BLEND_KM));
  const out = { cypresses: (a.cypresses || 0) * (1 - t) + (b.cypresses || 0) * t };
  for (const name in RANGES) {
    const p = a[name] || FLAT, q = b[name] || FLAT;
    out[name] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  }
  return out;
}

// hy: the horizon on screen; foot: where the visible land begins, a little
// lower. scroll: how far the view has turned, px.
export function drawHills(ctx, W, hy, foot, pal, km, scroll) {
  const line = skylineAt(km), size = hy / 198, step = 4;
  const air = mixC(pal.skyBot, pal.haze, 0.5);
  for (const name in RANGES) {
    const [left, right] = line[name], r = RANGES[name];
    if (left < 1 && right < 1) continue;
    const amp = x => (left + (right - left) * ease(clamp01(x / W))) * size;
    const along = x => (x + scroll * r.pace) / size + 4000;
    // measured from the foot, and sinking into it where the range ends
    const top = x => {
      const h = amp(x) * r.shape(along(x));
      return foot - h - (foot - hy) * Math.min(1, h / 8);
    };
    const shade = (c, fog) =>
      css(mixC([c[0] * pal.light[0], c[1] * pal.light[1], c[2] * pal.light[2]], air, Math.min(1, fog + 0.3 * pal.night)));

    const ridge = [];
    for (let x = 0; x < W + step; x += step) ridge.push([x, top(x)]);
    ctx.fillStyle = shade(r.color, r.fog);
    ctx.beginPath();
    ctx.moveTo(0, foot);
    for (const [x, y] of ridge) ctx.lineTo(x, y);
    ctx.lineTo(W + step, foot);
    ctx.fill();

    if (r.snow) {                                      // from the crest down to a ragged line
      ctx.fillStyle = shade([242, 245, 248], r.fog - 0.22);
      ctx.beginPath();
      for (const [x, y] of ridge) ctx.lineTo(x, y);
      for (const [x, y] of ridge.reverse()) {
        ctx.lineTo(x, Math.max(y, hy - amp(x) * (r.snow + 0.16 * jag(along(x) / 5))));
      }
      ctx.fill();
    }
    if (name === 'hills' && line.cypresses > 0.05) {   // rows of cypresses on the crests
      const from = scroll * r.pace, gap = 9 * size;
      ctx.globalAlpha = line.cypresses;
      ctx.fillStyle = shade([38, 62, 34], r.fog);
      ctx.beginPath();
      for (let n = Math.floor(from / gap); n * gap < from + W; n++) {
        if (soft(n / 6 + 77) < 0.6) continue;          // they come in groups
        const x = n * gap - from, h = (6 + 5 * grain(n * 3)) * size;
        const y = top(x) - h * 0.35;
        ctx.moveTo(x + 1.5 * size, y);
        ctx.ellipse(x, y, 1.5 * size, h / 2, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  // haze where they all meet the land, in thin flat strips: several times
  // cheaper than a gradient
  const top = Math.round(foot - 46 * size);
  ctx.fillStyle = css(pal.haze);
  for (let y = top; y < foot; y += 2) {
    ctx.globalAlpha = 0.85 * (y - top) / (foot - top);
    ctx.fillRect(0, y, W, Math.min(2, foot - y));
  }
  ctx.globalAlpha = 1;
}

// fair-weather clouds with flat bottoms, drifting
export function drawClouds(ctx, W, hy, pal, scroll, seconds) {
  const span = W + 240, count = Math.max(5, Math.round(span / 95));
  ctx.globalAlpha = pal.cloudA;
  for (let n = 0; n < count; n++) {
    const depth = grain(n * 11 + 5);                   // 0 high and near, 1 low and far
    const y = hy * (0.2 + 0.52 * depth), size = (1.15 - 0.75 * depth) * hy / 198;
    const along = n * span / count + grain(n * 7) * 70 + seconds * (3 - 2 * depth) - scroll * 0.8;
    const x = ((along % span) + span) % span - 120;
    for (const [color, lift, k] of [[pal.cloudLow, 0, 1], [pal.cloud, 3.5, 0.86]]) {
      ctx.fillStyle = css(color);
      ctx.beginPath();
      for (let b = -2; b <= 2; b++) {
        const r = (19 - Math.abs(b) * 4.5 + 8 * grain(n * 5 + b)) * size * k;
        const bx = x + b * 15 * size, by = y - lift * size;
        ctx.moveTo(bx - r, by);
        ctx.ellipse(bx, by, r, r * 0.82, 0, Math.PI, Math.PI * 2);
      }
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
