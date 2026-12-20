import { createCanvas, GlobalFonts, loadImage, Path2D } from '@napi-rs/canvas';
import fs from 'node:fs';
import { read } from './frames.mjs';
import { heat, fluid } from './surface.mjs';
for (const [name, alias] of [
  ['inter', 'Sans'],
  ['ibm-plex-mono', 'Mono'],
])
  for (const wt of [400, 500, 600, 700])
    if (
      !GlobalFonts.registerFromPath(
        `node_modules/@fontsource/${name}/files/${name}-latin-${wt}-normal.woff`,
        alias + wt,
      )
    )
      throw Error(name);
const { jobs, result } = JSON.parse(fs.readFileSync('cache/experiment.json'));
const screen = jobs.filter((j) => !j.id && j.dx === 0.8);
const hold = jobs.filter((j) => j.id);
const pictures = await Promise.all(
  ['hero', 'tilted'].map((x) => loadImage('studio/' + x + '.png')),
);
const samples = {};
function shot(id) {
  return (samples[id] ??= read(id));
}
const W = '#edf5ff',
  M = '#9bb3c7',
  G = '#69e2cf',
  B = '#62cfff',
  R = '#ff8978',
  D = '#061320',
  P = '#0b1c2c',
  L = '#243849',
  Y = '#ffc47c';
const deg = Math.PI / 180,
  cl = (v, l = 0, h = 1) => Math.min(h, Math.max(l, v)),
  pc = (v) => (v * 100).toFixed(1) + '%',
  num = (v) => String(v).padStart(2, '0');
const alpha = (co, x) =>
  co +
  Math.round(255 * cl(x))
    .toString(16)
    .padStart(2, '0');
let c;
function group(x, y, s, fn, theta = 0) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  if (theta) c.rotate(theta);
  fn();
  c.restore();
}
function clip(x, y, w, h, fn) {
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  fn();
  c.restore();
}
function paint(fill, stroke, lw = 1, p) {
  if (fill) {
    c.fillStyle = fill;
    p ? c.fill(p) : c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    p ? c.stroke(p) : c.stroke();
  }
}
function box(x, y, w, h, r, fill, stroke, lw) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  paint(fill, stroke, lw);
}
function dot(x, y, r, fill, stroke, lw) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  paint(fill, stroke, lw);
}
function line(x, y, X, Y, col = L, size = 1) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(X, Y);
  paint(null, col, size);
}
function text(t, x, y, sz = 15, col = W, align = 'left', wt = 600, mono = false) {
  c.font = `${sz}px ${mono ? 'Mono' : 'Sans'}${wt}`;
  c.fillStyle = col;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillText(String(t), x, y);
}
function m(t, x, y, s = 11, col = M, a = 'left', wt = 500) {
  text(t, x, y, s, col, a, wt, true);
}
function path(p, f, s, w) {
  paint(f, s, w, new Path2D(p));
}
function grad(x, y, u, v, ...cols) {
  let g = c.createLinearGradient(x, y, u, v);
  cols.forEach((col, i) => g.addColorStop(i / (cols.length - 1), col));
  return g;
}
function panel(x, y, w, h, id, title, sub = '', sel = false) {
  box(x, y, w, h, 8, P, sel ? G : L, sel ? 1.6 : 1);
  m(num(id), x + 14, y + 18, 13, G);
  text(title, x + 43, y + 18, 16);
  m(sub, x + w - 14, y + 18, 11, sel ? G : M, 'right');
  line(x, y + 36, x + w, y + 36, L);
}
function header(id, title) {
  box(0, 0, 1280, 720, 0, '#05111d');
  text('Spoon Splashback', 18, 29, 24, W, 'left', 700);
  line(249, 14, 249, 44, '#415060');
  text(title, 266, 30, 17.5, '#cfdeea', 'left', 500);
  m(
    `${num(id)}   /   ${['BASELINE', 'ANGLE TEST', 'FLOW', 'VALIDATION', 'REPLAY'][id - 1]}`,
    1074,
    30,
    12.5,
    G,
    'right',
  );
  line(1094, 15, 1094, 43, L);
  text('GPT-6.3 Astra', 1261, 30, 18, W, 'right', 700);
}
function footer(t, col = W, sub = '') {
  text(t, 640, sub ? 650 : 661, 23, col, 'center', 600);
  if (sub) m(sub, 640, 683, 12, M, 'center');
}
function grid(x, y, w, h, scale = 36) {
  let g = c.createRadialGradient(
    x + w * 0.47,
    y + h * 0.49,
    0,
    x + w * 0.47,
    y + h * 0.49,
    w * 0.57,
  );
  g.addColorStop(0, '#183751');
  g.addColorStop(1, '#081624');
  box(x, y, w, h, 0, g);
  for (let i = 0; i < w; i += scale) line(x + i, y, x + i, y + h, '#7298b515', 0.7);
  for (let j = 0; j < h; j += scale) line(x, y + j, x + w, y + j, '#7298b515', 0.7);
}
function spoon(a) {
  group(
    0,
    0,
    1,
    () => {
      const metal = grad(
        0,
        -16,
        0,
        3,
        '#f7fcff',
        '#a7bccf',
        '#485f79',
        '#a1b5c3',
        '#f9feff',
        '#728293',
      );
      path(
        'M-32 -12 Q0 12 32 -12 L46 -16.1 L134 -19.1 Q136 -18 134 -16.9 L46 -13.9 L32 -9.8 Q0 14.2 -32 -9.8 Q-34 -11 -32 -12 Z',
        metal,
        '#e1f3ff',
        0.38,
      );
      path('M-32 -12 Q0 12 32 -12 L46 -16.1 L134 -19.1', null, '#f4ffff', 0.58);
      path('M-32 -9.8 Q0 14.2 32 -9.8 L46 -13.9 L134 -16.9', null, '#576a80', 0.48);
    },
    -a * deg,
  );
}
function nozzle(off = 0) {
  group(off, -94, 1, () => {
    let silver = grad(
      -14,
      0,
      14,
      0,
      '#445568',
      '#a6b5bc',
      '#fcffff',
      '#a6b5c8',
      '#425267',
      '#243044',
      '#8299b4',
      '#effbff',
    );
    box(-14, -79, 28, 68, 3, silver);
    box(-15, -20, 30, 15, 1.7, silver, '#c1d3de', 0.55);
    box(-12, -5, 24, 5, 1, silver, '#70889f', 0.45);
    line(-11, 0, 11, 0, '#1b2e40', 1.2);
    line(-14.6, -17, 14.6, -17, '#102234', 0.6);
    line(-14.6, -16, 14.6, -16, '#ffffff91', 0.55);
    for (let i = -9; i < 10; i += 2) line(i, -3.4, i, -1, '#10293f6b', 0.48);
  });
}
function tag(x, y, t, color, size = 12, align = 'left') {
  let w = t.length * size * 0.604 + 17;
  let xx = x - (align === 'right' ? w : 0);
  box(xx, y - size * 0.9, w, size * 1.8, 4, '#05121ef5', alpha(color, 0.56), 0.8);
  m(t, xx + w / 2, y, size, color, 'center', 500);
}
function cutaway(x, y, w, h, j, index, opt = {}) {
  const f = shot(j.file)[index],
    a = j.angle,
    sm = w < 450,
    hot = !!opt.hot,
    sc = opt.zoom || w / 338,
    cx = x + w * 0.496,
    cy = y + h * 0.721;
  clip(x, y, w, h, () => {
    grid(x, y, w, h, sc * 17.5);
    group(cx, cy, sc, () => {
      if (opt.arc) {
        c.setLineDash([2, 2]);
        line(20, 0, 126, 0, '#bed0db91', 0.45);
        c.setLineDash([]);
        c.beginPath();
        c.arc(0, 0, 83, -a * deg, 0);
        paint(null, Y, 0.78);
        line(0, 0, 100 * Math.cos(a * deg), -100 * Math.sin(a * deg), '#ffc47c88', 0.55);
        text(a + '°', 91, -23, 8, Y, 'center');
      }
      if (!hot) {
        c.setLineDash([2.3, 2.8]);
        line(150, -234, 150, 25, alpha(opt.col || R, 0.82), 0.68);
        c.setLineDash([]);
        line(147, 25, 153, 25, opt.col || R, 0.62);
      }
      fluid(c, f, { scale: sm ? 1.75 : 2.7, hot, dots: !hot, vectors: hot });
      spoon(a);
      nozzle(j.x);
    });
    if (!hot && !opt.mini) {
      tag(cx + 150 * sc + 14, y + 21, 'YOU', opt.col || R, sm ? 10 : 12, 'right');
      if (!sm) {
        m('15 cm', cx + 150 * sc - 3, cy + 25 * sc + 15, 11, M, 'right');
      }
    }
    if (opt.label) tag(x + 14, y + 23, opt.label, opt.col || G, 12);
    if (opt.measure) {
      let col = opt.col || R;
      let xx = cx + 150 * sc;
      let contact = 0,
        yy = 0;
      for (let i = 0; i < f.p.length; i += 4)
        if (Math.abs(f.p[i] - 150) < 2 && f.p[i + 1] >= -25) {
          contact++;
          yy += f.p[i + 1];
        }
      if (contact && cy - (sc * yy) / contact > y + 36) {
        let pos = cy - (sc * yy) / contact;
        dot(xx, pos, 11, alpha(col, 0.15), col, 1.5);
        dot(xx, pos, 3.6, col, W, 1.1);
      }
    }
  });
  return f;
}
function graph(j, index, x, y, w, h, col, max = 0.55) {
  let data = shot(j.file);
  let X = (i) => x + (i / 210) * w,
    Y = (q) => y + h - (h * q) / max;
  for (let p of [0, 0.25, 0.5]) {
    let yy = Y(p);
    m(`${p * 100}%`, x - 9, yy, 10, M, 'right');
    line(x, yy, x + w, yy, '#304658', 0.7);
  }
  let end = Y(data[index].hits / j.emitted);
  c.beginPath();
  for (let i = 0; i <= index; i++) c.lineTo(X(i), Y(data[i].hits / j.emitted));
  paint(null, col, 2);
  c.lineTo(X(index), y + h);
  c.lineTo(x, y + h);
  c.closePath();
  paint(grad(x, y, x, y + h, alpha(col, 0.27), alpha(col, 0.015)));
  dot(X(index), end, 3.6, col, '#daf7ff', 0.9);
}
function plate(tilt) {
  panel(16, 59, 424, 644, 1, tilt ? 'Handle raised 35°' : 'Level tablespoon', '3D SETUP');
  clip(17, 96, 422, 526, () => c.drawImage(pictures[tilt ? 1 : 0], 17, 96, 422, 527.5));
  line(30, 629, 426, 629, L);
  for (let [j, label, value] of [
    [0, 'BOWL LENGTH', '64 mm'],
    [1, 'JET WIDTH', '12 mm'],
    [2, 'EXIT SPEED', '1.8 m/s'],
  ]) {
    m(label, 32 + 139 * j, 648, 11);
    text(value, 32 + 139 * j, 679, 20);
  }
}
function opening(d, index) {
  header(1, 'Why does rinsing a spoon soak your shirt?');
  plate(false);
  let j = screen[0];
  panel(452, 59, 812, 418, 2, 'Spoon cross-section', '2D FLIP / PIC     SLOW MOTION');
  let f = cutaway(453, 96, 810, 380, j, index, {
    label:
      index < 23
        ? 'Falling water'
        : index < 56
          ? 'Impact'
          : index < 207
            ? 'Splashback'
            : 'Run complete',
    col: index < 56 ? G : R,
    measure: true,
  });
  panel(452, 488, 382, 215, 3, 'Impact zone', '3×');
  clip(453, 525, 380, 177, () => {
    grid(453, 525, 380, 177, 48);
    group(644, 650, 6.2, () => {
      fluid(c, f, { x0: -35, x1: 35, y0: -11, y1: 25, scale: 7 });
      spoon(0);
    });
  });
  panel(846, 488, 418, 215, 4, 'Water reaching you', `${Math.round(f.time)} ms`);
  m('SHARE OF THE JET', 862, 550, 12, M);
  text(pc(f.hits / j.emitted), 1247, 550, 25, f.hits ? R : G, 'right', 700);
  graph(j, index, 899, 582, 343, 102, R);
}
function angles(d, index) {
  header(2, 'Which handle angle sends the least water back?');
  for (let [i, j] of screen.entries()) {
    let x = 16 + 420 * (i % 3),
      y = 59 + 282 * Math.floor(i / 3),
      locked = d > 4.4 && i === 5,
      col = i === 5 ? G : i === 0 ? R : W;
    panel(
      x,
      y,
      408,
      271,
      i + 1,
      j.angle + '°' + (i === 0 ? '   Flat' : ''),
      locked ? 'LOWEST' : '',
      locked,
    );
    cutaway(x + 1, y + 37, 406, 201, j, Math.min(80, Math.round(d * 24)), { col: i === 5 ? G : R });
    m('TOWARD YOU', x + 14, y + 252, 11, M);
    let pct = j.frac;
    box(x + 107, y + 248, 201, 7, 3, '#22394d');
    box(x + 107, y + 248, pct * 385, 7, 3, col);
    text(pc(pct), x + 393, y + 252, 18, col, 'right', 700);
  }
  footer(
    d < 4.3 ? 'Same spoon. Same stream. Only the angle changes.' : '35° sent the least water back.',
    d < 4.3 ? W : G,
    'Full-rinse totals   /   Dashed line 15 cm from the center of the spoon',
  );
}
function flow(d, index) {
  header(3, 'Why does raising the handle help?');
  plate(true);
  index = Math.min(78, Math.round(d * 24));
  let j = screen[5];
  panel(452, 59, 812, 544, 2, 'Water velocity', '2D FLIP / PIC     SLOW MOTION');
  cutaway(453, 96, 810, 447, j, index, { hot: true, arc: true });
  m('SPEED  /  m/s', 474, 565, 12, W);
  let grad = c.createLinearGradient(612, 0, 1223, 0);
  for (let i = 0; i <= 12; i++)
    grad.addColorStop(
      i / 12,
      `rgb(${heat((i * 2.6) / 12)
        .map(Math.round)
        .join(',')})`,
    );
  box(612, 560, 611, 9, 3, grad);
  for (let i = 0; i < 6; i++)
    m((i * 0.5).toFixed(1), 612 + (611 * i * 0.5) / 2.6, 586, 11, M, 'center');
  text('Most of the water runs off the low edge.', 857, 649, 22, G, 'center');
  text('A thinner stream still climbs the handle.', 857, 681, 18, W, 'center', 500);
}
function validation(d) {
  header(4, 'Does it still work if the stream moves?');
  let n = Math.round(120 * cl((d - 0.12) / 4.38));
  for (let side = 0; side < 2; side++) {
    let x = 16 + 630 * side,
      col = side ? G : R,
      title = side ? '35°   Handle raised' : '0°   Flat',
      tests = hold.filter((q) => q.angle === (side ? 35 : 0)),
      mean = n ? tests.slice(0, n).reduce((a, b) => a + b.frac, 0) / n : 0;
    panel(x, 59, 618, 544, side + 1, title, `${n} / 120  PAIRED TESTS`);
    for (let i = 0; i < 3; i++) {
      let j = tests[i],
        left = x + 10 + i * 200;
      cutaway(left, 106, 197, 115, j, Math.round(cl((d - 0.12) / 3.8) * 77), { mini: true, col });
      m(`JET  ${j.width} mm`, left + 98, 236, 11, M, 'center');
    }
    line(x + 12, 254, x + 606, 254);
    text('Average reaching you', x + 18, 286, 16, W);
    text(pc(mean), x + 597, 286, 30, col, 'right', 700);
    let X = (q) => x + 62 + ((q + 7) / 14) * 524,
      Y = (q) => 525 - (207 * q) / 0.6;
    for (let i = 0; i <= 3; i++) {
      let yy = Y(0.2 * i);
      m(`${i * 20}%`, x + 49, yy, 11, M, 'right');
      line(x + 62, yy, x + 586, yy, '#233b4e');
    }
    for (let i of [-7, -3.5, 0, 3.5, 7]) {
      let xx = X(i);
      line(xx, 318, xx, 525, '#213749');
      m(i > 0 ? '+' + i : i, xx, 543, 11, M, 'center');
    }
    for (let i = 0; i < n; i++) {
      let q = tests[i],
        xx = X(q.x),
        yy = Y(q.frac);
      dot(xx, yy, 2.3 + q.width * 0.042, alpha(col, 0.8), '#d3f4ffab', 0.6);
      if (i >= n - 2 && d < 4.5) dot(xx, yy, 6, null, W, 1);
    }
    if (n > 0) {
      c.setLineDash([4, 5]);
      line(x + 62, Y(mean), x + 586, Y(mean), col, 1);
      c.setLineDash([]);
    }
    m('JET OFFSET FROM CENTER  /  mm', x + 318, 575, 12, M, 'center');
  }
  footer(
    d < 4.4
      ? '120 matched pairs. We varied the speed, width and aim.'
      : `The tilted spoon sent less water back in ${result.wins} of 120 pairs.`,
    d < 4.4 ? W : G,
    'One dot per rinse   /   Same jet settings on both sides',
  );
}
function replay(d, index) {
  header(5, 'Same rinse. Just lift the handle.');
  for (let i = 0; i < 2; i++) {
    let x = 16 + 630 * i,
      col = i ? G : R,
      j = screen[i * 5];
    panel(
      x,
      59,
      618,
      544,
      i + 1,
      i ? '35°   Handle raised' : '0°   Flat',
      d < 4.75 ? 'SAME JET   /   REPLAY' : 'IMPACT STILL   /   164 ms',
    );
    let f = cutaway(x + 1, 96, 616, 350, j, d < 4.75 ? index : 82, { col, measure: true });
    text(d < 4.75 ? 'Water reaching you' : 'Total reaching you', x + 17, 475, 16, M);
    text(pc(shot(j.file)[index].hits / j.emitted), x + 601, 475, 25, col, 'right', 700);
    graph(j, index, x + 52, 503, 541, 80, col);
  }
  footer(
    `${Math.round(100 * result.reduction)}% less splashback across 120 paired tests.`,
    G,
    '2D fluid simulation   /   Water crossing the line within 420 ms   /   Not a physical test',
  );
}
export function renderer(w = 1920) {
  let cvs = createCanvas(w, (w * 9) / 16);
  c = cvs.getContext('2d');
  c.scale(w / 1280, w / 1280);
  c.lineCap = c.lineJoin = 'round';
  c.imageSmoothingQuality = 'high';
  return (t) => {
    const i = Math.floor(t / 6),
      d = t % 6;
    let index = Math.round(cl((d + 0.035) / 4.75) * 210);
    [opening, angles, flow, validation, replay][i](d, index);
    return cvs;
  };
}
