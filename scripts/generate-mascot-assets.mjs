#!/usr/bin/env node
/**
 * Generates KIP (Knowledgeable Intelligent Pathfinder) mascot vector master,
 * 1024x640 (8 cols x 5 rows, 128x128/frame, 40 frames) PNG sprite atlas,
 * app icon PNG, splash PNG, and sprite-manifest.json using pure Node.js (zero native deps).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT_DIR = path.resolve(process.cwd(), 'apps/mobile/assets/kip');
if (!process.argv.includes('--force') && fs.existsSync(path.join(OUT_DIR, 'kip-sprite-atlas.png'))) {
  console.log(
    '[KIP] 3D mascot sprite atlas & face-zoom icons already exist. Pass --force only if you intentionally want to regenerate 2D fallback placeholders.',
  );
  process.exit(0);
}
fs.mkdirSync(OUT_DIR, { recursive: true });

// --- Minimal Pure-Node RGBA PNG Encoder ---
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

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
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
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function setPixel(buf, w, h, x, y, r, g, b, a = 255) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || iy < 0 || ix >= w || iy >= h) return;
  const idx = (iy * w + ix) * 4;
  const srcA = a / 255;
  const dstA = buf[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  buf[idx] = Math.round((r * srcA + buf[idx] * dstA * (1 - srcA)) / outA);
  buf[idx + 1] = Math.round((g * srcA + buf[idx + 1] * dstA * (1 - srcA)) / outA);
  buf[idx + 2] = Math.round((b * srcA + buf[idx + 2] * dstA * (1 - srcA)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

function drawCircle(buf, w, h, cx, cy, radius, color) {
  const [r, g, b, a = 255] = color;
  const r2 = radius * radius;
  for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
    for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r2) {
        setPixel(buf, w, h, x, y, r, g, b, a);
      }
    }
  }
}

function drawDiamond(buf, w, h, cx, cy, rx, ry, color) {
  const [r, g, b, a = 255] = color;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const val = Math.abs(x - cx) / rx + Math.abs(y - cy) / ry;
      if (val <= 1.0) {
        setPixel(buf, w, h, x, y, r, g, b, a);
      }
    }
  }
}

// KIP Official Palette
const MINT = [166, 232, 207, 255]; // #A6E8CF
const MINT_SHADE = [126, 206, 178, 255];
const PRIMARY = [20, 43, 50, 255]; // #142B32
const BG_DARK = [16, 27, 32, 255]; // #101B20
const ACCENT = [240, 201, 135, 255]; // #F0C987
const WHITE = [243, 247, 245, 255]; // #F3F7F5
const DANGER = [232, 122, 122, 255];

function drawKipFrame(buf, w, h, ox, oy, size, state, frameIdx) {
  const s = size / 128;
  const phase = (frameIdx / 6) * Math.PI * 2;
  const bob = state === 'arrival' ? -Math.abs(Math.sin(phase)) * 10 * s : Math.sin(phase) * 3 * s;
  const walkSwing = state === 'walking' || state === 'journey' ? Math.sin(phase) * 6 * s : 0;

  const cx = ox + 64 * s;
  const cy = oy + 66 * s + bob;

  // Curved trail-inspired tail
  drawCircle(buf, w, h, cx + 30 * s, cy + 12 * s, 10 * s, MINT_SHADE);
  drawCircle(buf, w, h, cx + 38 * s, cy + 4 * s, 7 * s, MINT);
  drawCircle(buf, w, h, cx + 42 * s, cy - 4 * s, 4 * s, ACCENT);

  // Short legs
  drawCircle(buf, w, h, cx - 14 * s + walkSwing, cy + 32 * s, 9 * s, MINT_SHADE);
  drawCircle(buf, w, h, cx + 14 * s - walkSwing, cy + 32 * s, 9 * s, MINT_SHADE);

  // Rounded friendly body silhouette
  drawCircle(buf, w, h, cx, cy, 34 * s, MINT);
  drawCircle(buf, w, h, cx, cy - 10 * s, 28 * s, MINT);

  // Distinctive compass-inspired mark on forehead
  const compassColor = state === 'error' ? DANGER : ACCENT;
  drawDiamond(buf, w, h, cx, cy - 22 * s, 6 * s, 10 * s, compassColor);
  drawDiamond(buf, w, h, cx, cy - 22 * s, 10 * s, 4 * s, compassColor);
  drawCircle(buf, w, h, cx, cy - 22 * s, 2.5 * s, PRIMARY);

  // Calm, adventurous eyes
  const eyeY = cy - 4 * s;
  drawCircle(buf, w, h, cx - 11 * s, eyeY, 4.5 * s, PRIMARY);
  drawCircle(buf, w, h, cx + 11 * s, eyeY, 4.5 * s, PRIMARY);
  drawCircle(buf, w, h, cx - 12.5 * s, eyeY - 1.5 * s, 1.5 * s, WHITE);
  drawCircle(buf, w, h, cx + 9.5 * s, eyeY - 1.5 * s, 1.5 * s, WHITE);

  // State accent indicator
  if (state === 'thinking' || state === 'syncing') {
    const dotOffset = (frameIdx % 3) * 8 * s;
    drawCircle(buf, w, h, cx - 8 * s + dotOffset, cy - 42 * s, 3.5 * s, ACCENT);
  } else if (state === 'arrival') {
    drawDiamond(buf, w, h, cx - 28 * s, cy - 34 * s, 4 * s, 6 * s, ACCENT);
    drawDiamond(buf, w, h, cx + 28 * s, cy - 34 * s, 4 * s, 6 * s, ACCENT);
  }
}

// 1. Vector Master SVG
const mascotSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128" role="img" aria-label="KIP Mascot">
  <title>KIP — Knowledgeable Intelligent Pathfinder</title>
  <!-- Curved trail-inspired tail -->
  <path d="M92 78 C108 78, 112 62, 104 52" fill="none" stroke="#7ECEB2" stroke-width="10" stroke-linecap="round"/>
  <circle cx="104" cy="52" r="4" fill="#F0C987"/>
  <!-- Short legs -->
  <ellipse cx="50" cy="98" rx="9" ry="10" fill="#7ECEB2"/>
  <ellipse cx="78" cy="98" rx="9" ry="10" fill="#7ECEB2"/>
  <!-- Friendly rounded navigation creature body -->
  <circle cx="64" cy="64" r="34" fill="#A6E8CF"/>
  <!-- Compass-inspired forehead mark -->
  <polygon points="64,34 69,44 64,54 59,44" fill="#F0C987"/>
  <polygon points="54,44 64,40 74,44 64,48" fill="#F0C987"/>
  <circle cx="64" cy="44" r="2.5" fill="#142B32"/>
  <!-- Calm, adventurous expression -->
  <circle cx="53" cy="62" r="4.5" fill="#142B32"/>
  <circle cx="75" cy="62" r="4.5" fill="#142B32"/>
  <circle cx="51.5" cy="60.5" r="1.5" fill="#F3F7F5"/>
  <circle cx="73.5" cy="60.5" r="1.5" fill="#F3F7F5"/>
  <path d="M58 72 Q64 77 70 72" fill="none" stroke="#142B32" stroke-width="3" stroke-linecap="round"/>
</svg>
`;
fs.writeFileSync(path.join(OUT_DIR, 'kip-mascot.svg'), mascotSvg, 'utf8');

// 2. 1024x640 Sprite Atlas (8 cols x 5 rows = 40 frames at 128x128)
const ATLAS_W = 1024;
const ATLAS_H = 640;
const FRAME_SIZE = 128;
const atlasBuf = Buffer.alloc(ATLAS_W * ATLAS_H * 4, 0);

const stateLayout = [
  { state: 'idle', start: 0, count: 6 },
  { state: 'walking', start: 6, count: 6 },
  { state: 'journey', start: 12, count: 6 },
  { state: 'arrival', start: 18, count: 6 },
  { state: 'thinking', start: 24, count: 6 },
  { state: 'syncing', start: 30, count: 6 },
  { state: 'error', start: 36, count: 4 },
];

for (const entry of stateLayout) {
  for (let i = 0; i < entry.count; i++) {
    const slot = entry.start + i;
    const col = slot % 8;
    const row = Math.floor(slot / 8);
    drawKipFrame(atlasBuf, ATLAS_W, ATLAS_H, col * FRAME_SIZE, row * FRAME_SIZE, FRAME_SIZE, entry.state, i);
  }
}

fs.writeFileSync(path.join(OUT_DIR, 'kip-sprite-atlas.png'), encodePng(ATLAS_W, ATLAS_H, atlasBuf));
fs.writeFileSync(
  path.join(OUT_DIR, 'sprite-manifest.json'),
  JSON.stringify(
    {
      width: ATLAS_W,
      height: ATLAS_H,
      columns: 8,
      rows: 5,
      frameSize: FRAME_SIZE,
      totalFrames: 40,
      states: Object.fromEntries(
        stateLayout.map((s) => [s.state, { startFrame: s.start, frameCount: s.count, fps: 8 }]),
      ),
    },
    null,
    2,
  ),
);

// 3. App Icon & Splash (512x512 on #101B20 dark background)
const ICON_SIZE = 512;
const iconBuf = Buffer.alloc(ICON_SIZE * ICON_SIZE * 4);
for (let i = 0; i < ICON_SIZE * ICON_SIZE; i++) {
  iconBuf[i * 4] = BG_DARK[0];
  iconBuf[i * 4 + 1] = BG_DARK[1];
  iconBuf[i * 4 + 2] = BG_DARK[2];
  iconBuf[i * 4 + 3] = 255;
}
drawCircle(iconBuf, ICON_SIZE, ICON_SIZE, 256, 256, 210, PRIMARY);
drawKipFrame(iconBuf, ICON_SIZE, ICON_SIZE, 64, 64, 384, 'idle', 0);

const iconPng = encodePng(ICON_SIZE, ICON_SIZE, iconBuf);
fs.writeFileSync(path.join(OUT_DIR, 'icon.png'), iconPng);
fs.writeFileSync(path.join(OUT_DIR, 'splash.png'), iconPng);

console.log('Generated KIP mascot assets in:', OUT_DIR);
