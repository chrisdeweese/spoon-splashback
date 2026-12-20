import { readFileSync } from 'node:fs';
export function read(file) {
  const buf = readFileSync(`cache/${file}.bin`),
    data = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
  let arr = [];
  for (let i = 0; i < data.length; ) {
    let [time, n, emit, hits, away, peak] = data.subarray(i, i + 6);
    i += 6;
    arr.push({ time, n, emit, hits, away, peak, p: data.subarray(i, i + 4 * n) });
    i += n * 4;
  }
  return arr;
}
