// アプリの図柄（PNG）を生成する台本。描く部品を入れずに、PNG を直接書き出す。
// 図柄: 強調の色の角丸の背景に、重なった 2 枚の硬貨。
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x + 0.5, y + 0.5, size);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const smooth = (d) => Math.max(0, Math.min(1, 0.5 - d));
function draw(maskable) {
  return (x, y, s) => {
    const u = x / s, v = y / s;
    // 背景: 上から下へ、青から濃い青
    let col = mix([0, 122, 255], [0, 64, 160], v);
    if (!maskable) {
      const r = 0.22, dx = Math.max(Math.abs(u - 0.5) - (0.5 - r), 0), dy = Math.max(Math.abs(v - 0.5) - (0.5 - r), 0);
      const d = (Math.hypot(dx, dy) - r) * s;
      if (d > 0.5) return [0, 0, 0, 0];
    }
    const scale = maskable ? 0.78 : 1;
    const cu = (u - 0.5) / scale + 0.5, cv = (v - 0.5) / scale + 0.5;
    const coin = (cx, cy, rr, fill) => {
      const d = (Math.hypot(cu - cx, cv - cy) - rr) * s * scale;
      const ring = (Math.abs(Math.hypot(cu - cx, cv - cy) - rr * 0.72) - 0.018) * s * scale;
      col = mix(col, fill, smooth(d));
      col = mix(col, mix(fill, [0, 0, 0], 0.18), smooth(ring) * smooth(d));
    };
    coin(0.4, 0.42, 0.22, [255, 214, 102]);
    coin(0.6, 0.6, 0.22, [255, 255, 255]);
    return [...col, 255];
  };
}
writeFileSync(new URL('../public/icon-192.png', import.meta.url), png(192, draw(false)));
writeFileSync(new URL('../public/icon-512.png', import.meta.url), png(512, draw(false)));
writeFileSync(new URL('../public/icon-maskable-512.png', import.meta.url), png(512, draw(true)));
writeFileSync(new URL('../public/apple-touch-icon.png', import.meta.url), png(180, draw(true)));
console.log('icons written');
