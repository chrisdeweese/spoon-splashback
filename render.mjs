import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { chmodSync, existsSync } from 'node:fs';
import { renderer } from './film.mjs';
if (!existsSync('cache/foley.wav')) await import('./foley.mjs');
const local = 'node_modules/@ffmpeg-installer/darwin-arm64/ffmpeg';
const ff = process.env.FFMPEG || (existsSync(local) ? local : 'ffmpeg');
if (ff === local) chmodSync(ff, 0o755);
if (!existsSync('cache/experiment.json')) throw Error('Run npm run simulate before rendering.');
let run = spawn(
  ff,
  [
    '-loglevel',
    'error',
    '-y',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgba',
    '-s',
    '1920x1080',
    '-r',
    '30',
    '-i',
    'pipe:0',
    '-i',
    'cache/foley.wav',
    '-vf',
    'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-c:v',
    'libx264',
    '-threads',
    '6',
    '-crf',
    '14',
    '-preset',
    'medium',
    '-profile:v',
    'high',
    '-level',
    '4.1',
    '-maxrate',
    '14M',
    '-bufsize',
    '28M',
    '-g',
    '60',
    '-colorspace',
    'bt709',
    '-color_primaries',
    'bt709',
    '-color_trc',
    'bt709',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    '-metadata',
    'title=Spoon Splashback | A 2D fluid experiment',
    'cache/Spoon-Splashback.mp4',
  ],
  { stdio: ['pipe', 'ignore', 'inherit'] },
);
const done = once(run, 'exit'),
  draw = renderer();
for (let f = 0; f < 900; f++) {
  if (f % 90 === 0) console.log(`${f} / 900`);
  if (!run.stdin.write(draw(f / 30).data())) await once(run.stdin, 'drain');
}
run.stdin.end();
if ((await done)[0]) throw Error('FFmpeg error');
console.log('Finished');
