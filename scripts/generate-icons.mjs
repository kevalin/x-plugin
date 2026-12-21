import { mkdir, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import path from 'node:path';

/**
 * Pure-Node PNG generator (no native canvas/sharp deps).
 * Renders a crisp Linear-inspired dark obsidian squircle with a luminous indigo/white X-signal mark.
 */
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function distSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay));
  const dx = pax - bax * h;
  const dy = pay - bay * h;
  return Math.hypot(dx, dy);
}

function roundedBoxSDF(px, py, bx, by, r) {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const aa = 1.4 / size;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Normalized coords in [-1, 1]
      const nx = ((x + 0.5) / size) * 2 - 1;
      const ny = ((y + 0.5) / size) * 2 - 1;

      // Squircle container
      const boxDist = roundedBoxSDF(nx, ny, 0.92, 0.92, 0.42);
      const bgAlpha = 1 - smoothstep(-aa, aa, boxDist);

      if (bgAlpha <= 0.001) {
        continue;
      }

      // Pure X obsidian dark surface with subtle top-left X-blue sheen
      const tGrad = clamp((ny + 1) * 0.5);
      const glow = Math.exp(-((nx + 0.45) ** 2 + (ny + 0.55) ** 2) * 2.4);
      let r = 6 + tGrad * 8 + glow * 8;
      let g = 7 + tGrad * 9 + glow * 32;
      let b = 9 + tGrad * 11 + glow * 54;

      // Crisp 1px-feel inner rim border
      const borderBand = 1 - smoothstep(0, aa * 1.4, Math.abs(boxDist + 0.045));
      const topHighlight = clamp(1 - (ny + 1) * 0.55);
      r += borderBand * (32 + topHighlight * 28);
      g += borderBand * (35 + topHighlight * 30);
      b += borderBand * (40 + topHighlight * 36);

      // Stylized "X" + X-blue (#1d9bf0) signal dot
      const stroke = size <= 16 ? 0.125 : 0.105;
      const d1 = distSegment(nx, ny, -0.44, -0.42, 0.44, 0.42);
      const d2 = distSegment(nx, ny, -0.44, 0.42, 0.44, -0.42);
      const xShape = Math.min(d1, d2);
      const xMask = 1 - smoothstep(stroke - aa, stroke + aa, xShape);

      // Signal dot in top-right quadrant (X signature blue #1d9bf0)
      const dotDist = Math.hypot(nx - 0.50, ny + 0.50) - 0.115;
      const dotMask = 1 - smoothstep(-aa, aa, dotDist);

      // Composite crisp X off-white (#e7e9ea)
      r = r * (1 - xMask) + 231 * xMask;
      g = g * (1 - xMask) + 233 * xMask;
      b = b * (1 - xMask) + 234 * xMask;

      // Composite X signature blue dot (#1d9bf0)
      r = r * (1 - dotMask) + 29 * dotMask;
      g = g * (1 - dotMask) + 155 * dotMask;
      b = b * (1 - dotMask) + 240 * dotMask;

      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(clamp(r / 255) * 255);
      rgba[idx + 1] = Math.round(clamp(g / 255) * 255);
      rgba[idx + 2] = Math.round(clamp(b / 255) * 255);
      rgba[idx + 3] = Math.round(clamp(bgAlpha) * 255);
    }
  }

  return encodePNG(size, size, rgba);
}

const outDir = path.resolve(process.cwd(), 'public/icon');
await mkdir(outDir, { recursive: true });

for (const size of [16, 32, 48, 128]) {
  const png = renderIcon(size);
  await writeFile(path.join(outDir, `${size}.png`), png);
  console.log(`Generated ${size}x${size} -> public/icon/${size}.png (${png.length} bytes)`);
}
