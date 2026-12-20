import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import { availableParallelism } from 'node:os';
const workers = Math.max(1, Math.min(7, availableParallelism() - 1));
const exec = promisify(execFile);
// Reuse the same inlet conditions within each comparison. The validation
// series uses independent seeds and is never used to select the tilt.
let seed = 14445;
const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
const jobs = [];
const angles = [0, 7, 14, 21, 28, 35];
for (const dx of [1, 0.8, 0.65])
  for (const angle of angles)
    jobs.push({
      type: 'screen',
      id: 0,
      angle,
      dx,
      speed: 1.8,
      width: 12,
      x: 0,
      seed: 12,
      file: dx === 0.8 ? `shot${angle}` : null,
    });
for (let i = 0; i < 120; i++) {
  const width = [9.6, 12, 14.4][Math.floor(rand() * 3)],
    speed = +(1.25 + 1.1 * rand()).toFixed(3),
    x = +(-7 + 14 * rand()).toFixed(3);
  for (let angle of [0, 35])
    jobs.push({
      type: 'holdout',
      id: i + 1,
      angle,
      dx: 0.8,
      speed,
      width,
      x,
      seed: 408 + i,
      file: i < 3 ? `pair${i}_${angle}` : null,
    });
}
let cursor = 0;
async function worker() {
  while (cursor < jobs.length) {
    let j = jobs[cursor++];
    let r = (
      await exec('./cache/fluid', [
        j.angle,
        j.width,
        j.speed,
        j.x,
        j.dx,
        j.seed,
        420,
        j.file ? `cache/${j.file}.bin` : '-',
      ])
    ).stdout
      .trim()
      .split(',')
      .map(Number);
    [j.emitted, j.hits, j.away, j.remaining] = r.slice(-4);
    j.frac = j.hits / j.emitted;
    if (!(j.frac >= 0 && j.frac <= 1)) throw Error(JSON.stringify(j));
    if (cursor % 40 === 0) console.log(cursor + ' / ' + jobs.length);
  }
}
await Promise.all(Array.from({ length: workers }, worker));
let tests = jobs.filter((j) => j.type === 'holdout');
let paired = Array.from({ length: 120 }, (_, i) => tests.slice(2 * i, 2 * i + 2));
for (let [b, t] of paired) {
  if (b.emitted !== t.emitted || b.id !== t.id || b.speed !== t.speed || t.x !== b.x)
    throw Error('Mismatched input');
}
const mean = (i, p = paired) => p.reduce((a, b) => a + b[i].frac, 0) / p.length;
const effect = (p) => 1 - mean(1, p) / mean(0, p);
// Resample whole pairs, not individual particles.
let boot = Array.from({ length: 4000 }, () =>
  effect(Array.from({ length: 120 }, () => paired[Math.floor(rand() * 120)])),
).sort((a, b) => a - b);
let result = {
  base: mean(0),
  tilt: mean(1),
  reduction: effect(paired),
  wins: paired.filter(([b, t]) => t.frac < b.frac).length,
  interval: [boot[100], boot[3899]],
};
console.log(result);
fs.writeFileSync('cache/experiment.json', JSON.stringify({ result, jobs }, null, 2));
let keys = Object.keys(jobs[0]);
fs.writeFileSync(
  'cache/runs.csv',
  [keys.join(','), ...jobs.map((j) => keys.map((k) => j[k]).join(','))].join('\n') + '\n',
);
