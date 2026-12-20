import { renderer } from './film.mjs';
import fs from 'node:fs';
let render = renderer(+process.env.W || 1280);
for (let s of process.argv.slice(2))
  fs.writeFileSync('cache/f' + s + '.jpg', render(Number(s)).toBuffer('image/jpeg', 94));
