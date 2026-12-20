import { createCanvas } from '@napi-rs/canvas';
// Compact splats reconstruct a smooth free-surface contour from transported markers.
// The color legend uses particle velocity, never the orientation or run metadata.
const ramps = [
  [24, 54, 150],
  [22, 143, 255],
  [0, 222, 227],
  [39, 232, 142],
  [208, 235, 62],
  [255, 145, 40],
  [240, 51, 52],
];
export function heat(s) {
  let a = Math.min(5.9999, (s * 6) / 2.6),
    i = a | 0;
  return ramps[i].map((v, k) => v + (ramps[i + 1][k] - v) * (a - i));
}
const lut = Array.from({ length: 320 }, (_, i) => heat(i * 0.01));
const pool = new Map();
function buffer(w, h) {
  const key = w * 10000 + h;
  if (!pool.has(key)) {
    let cvs = createCanvas(w, h),
      ctx = cvs.getContext('2d');
    pool.set(key, {
      cvs,
      ctx,
      d: new Float32Array(w * h),
      v: new Float32Array(w * h),
      img: ctx.createImageData(w, h),
      a: new Int32Array(w * h),
      b: new Uint8Array(w * h),
    });
  }
  return pool.get(key);
}
export function fluid(
  c,
  f,
  {
    x0 = -175,
    x1 = 175,
    y0 = -82,
    y1 = 142,
    scale = 2.5,
    hot = false,
    dots = true,
    vectors = false,
  } = {},
) {
  let w = Math.ceil((x1 - x0) * scale),
    h = Math.ceil((y1 - y0) * scale);
  let { cvs, ctx, d, v, img, a, b } = buffer(w, h),
    out = img.data;
  d.fill(0);
  out.fill(0);
  b.fill(0);
  if (hot) v.fill(0);
  const p = f.p,
    r = Math.max(1.55, scale * 0.98),
    invr = 1 / (r * r);
  let n = 0;
  for (let i = 0; i < p.length; i += 4) {
    let xx = (p[i] - x0) * scale,
      yy = (y1 - p[i + 1]) * scale;
    if (xx < r + 1 || xx >= w - r - 1 || yy < r + 1 || yy >= h - r - 1) continue;
    let speed = hot ? Math.sqrt(p[i + 2] ** 2 + p[i + 3] ** 2) : 0;
    for (let y = Math.ceil(yy - r); y <= yy + r; y++) {
      let q = (yy - y) ** 2;
      for (let x = Math.ceil(xx - r); x <= xx + r; x++) {
        let z = 1 - (q + (x - xx) ** 2) * invr;
        if (z <= 0) continue;
        z = z * z * z;
        let k = y * w + x;
        if (!b[k]) {
          b[k] = 1;
          a[n++] = k;
        }
        d[k] += z;
        if (hot) v[k] += z * speed;
      }
    }
  }
  for (let j = 0; j < n; j++) {
    let k = a[j],
      z = d[k];
    if (z < 0.062) continue;
    let j4 = k * 4;
    let dx = d[k + 1] - d[k - 1],
      dy = d[k + w] - d[k - w],
      facing = (0.48 * dx + 0.88 * dy) * scale * 0.14,
      edge = Math.max(0, 1 - z * 0.36),
      glint = Math.max(0, Math.min(1, facing * edge));
    let ripple = Math.sin((k % w) * 0.21 + (k / w) * 0.36 + f.time * 0.125) * 3.4;
    if (hot) {
      let col = lut[Math.min(319, ((100 * v[k]) / z) | 0)];
      out[j4] = col[0] + glint * 32;
      out[j4 + 1] = col[1] + glint * 32;
      out[j4 + 2] = col[2] + glint * 32;
    } else {
      let shine = edge * edge * 72 + glint * 160;
      out[j4] = 14 + shine + ripple;
      out[j4 + 1] = 112 + shine + edge * 42 + ripple + Math.min(32, Math.abs(dx) * 25);
      out[j4 + 2] = 190 + shine + edge * 28 + ripple;
    }
    out[j4 + 3] = Math.min(255, (z - 0.062) * 1250);
  }
  ctx.putImageData(img, 0, 0);
  c.drawImage(cvs, x0, -y1, w / scale, h / scale);
  if (dots) {
    c.beginPath();
    for (let i = 0; i < p.length; i += 4) {
      const hash = Math.imul(i + 72, 1597334677) >>> 0;
      if (hash > 146000000) continue;
      let x = p[i],
        y = -p[i + 1],
        l = 0.18;
      c.moveTo(x, y);
      c.lineTo(x + p[i + 2] * l, y - p[i + 3] * l);
    }
    c.lineWidth = 0.56;
    c.strokeStyle = '#c1f5ffb8';
    c.stroke();
  }
  if (vectors) {
    let seen = new Set();
    c.beginPath();
    for (let i = 0; i < p.length; i += 4) {
      let x = p[i],
        y = -p[i + 1],
        key = Math.floor(x / 9) * 300 + Math.floor(y / 9);
      if (seen.has(key)) continue;
      let u = p[i + 2],
        v = -p[i + 3],
        l = Math.hypot(u, v);
      if (l < 0.1) continue;
      seen.add(key);
      u /= l;
      v /= l;
      let xx = x + u * 2.8,
        yy = y + v * 2.8;
      c.moveTo(x - u * 2.8, y - v * 2.8);
      c.lineTo(xx, yy);
      c.lineTo(xx - 1.85 * u + 1.3 * v, yy - 1.85 * v - 1.3 * u);
      c.moveTo(xx, yy);
      c.lineTo(xx - 1.85 * u - 1.3 * v, yy - 1.85 * v + 1.3 * u);
    }
    c.strokeStyle = '#00152ab0';
    c.lineWidth = 1.14;
    c.stroke();
    c.strokeStyle = '#f7ffff';
    c.lineWidth = 0.48;
    c.stroke();
  }
}
