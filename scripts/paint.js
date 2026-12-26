/* The games' shared paintbox: poster colours and a few canvas shapes. */

export const TAU = Math.PI * 2;

export const INK = '#181510';
export const CREAM = '#f3eedd';
export const YELLOW = '#f2c230';
export const RED = '#c62f1e';
export const RED_DARK = '#8f2013';
export const RED_LIGHT = '#e2705c';
export const STEEL = '#c9c6bb';
export const GOLD = '#b8923a';
export const IRON = '#5b564a';
export const ASPHALT = '#77715f';
export const SKIN = '#dcaa82';
export const HELMET = '#d9a441';
export const WORN = '#8d8268';           // canvas showing through an old tyre
export const FONT = "'Fraunces', Georgia, serif";

export const disc = (ctx, x, y, r, fill) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
};
// roundRect() is missing on older iPhones
export const rounded = (ctx, x, y, w, h, r) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};
export const box = (ctx, x, y, w, h, r, fill) => {
  ctx.fillStyle = fill;
  rounded(ctx, x, y, w, h, r);
  ctx.fill();
};
export const line = (ctx, pts, width, color) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.stroke();
};
