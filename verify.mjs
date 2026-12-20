import fs from 'node:fs';
import assert from 'node:assert/strict';
import { read } from './frames.mjs';
const replay = process.argv.includes('--replay');
const root = replay ? 'cache' : 'data';
const { jobs, result } = JSON.parse(fs.readFileSync(root + '/experiment.json'));
const lines = fs
  .readFileSync(root + '/runs.csv', 'utf8')
  .trim()
  .split(/\r?\n/);
const keys = lines.shift().split(',');
assert.deepEqual(keys, Object.keys(jobs[0]));
assert.deepEqual(
  lines,
  jobs.map((j) => keys.map((k) => j[k]).join(',')),
);
assert.equal(jobs.length, 258);
let pairs = jobs.filter((j) => j.id),
  sum = [0, 0],
  won = 0;
for (let i = 0; i < 120; i++) {
  let [a, b] = pairs.slice(i * 2, i * 2 + 2);
  for (let k of ['id', 'seed', 'dx', 'speed', 'width', 'x', 'emitted']) assert.equal(a[k], b[k]);
  assert.equal(a.angle, 0);
  assert.equal(b.angle, 35);
  sum[0] += a.hits / a.emitted;
  sum[1] += b.hits / b.emitted;
  if (b.hits < a.hits) won++;
}
assert.equal(won, result.wins);
assert.equal(sum[0] / 120, result.base);
assert.equal(sum[1] / 120, result.tilt);
assert.ok(Math.abs(1 - sum[1] / sum[0] - result.reduction) < 1e-12);
for (let j of jobs) {
  assert.ok(j.hits + j.away <= j.emitted);
  assert.equal(j.frac, j.hits / j.emitted);
  if (!replay || !j.file) continue;
  let frames = read(j.file);
  assert.equal(frames.length, 211);
  assert.equal(j.hits, frames.at(-1).hits);
  assert.equal(j.emitted, frames.at(-1).emit);
  let prev = 0;
  for (const f of frames) {
    assert(f.hits >= prev);
    prev = f.hits;
    assert(f.p.every(Number.isFinite));
  }
}
for (let dx of [1, 0.8, 0.65]) {
  let runs = jobs.filter((j) => !j.id && j.dx === dx);
  assert.equal(runs.length, 6);
  assert.equal(runs.sort((a, b) => a.frac - b.frac)[0].angle, 35);
}
console.log(result);
