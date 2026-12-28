// One-off icon generator: 1024x1024 PNG, blue field + white loupe glyph.
// Hand-rolled PNG encoder (zlib + CRC32) — no image deps needed.
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";

const W = 1024, H = 1024;
const buf = Buffer.alloc(W * H * 4);

// Palette (Apple-ish blue from the design system accent, light variant)
const BG = [0x00, 0x88, 0xff, 255];
const FG = [255, 255, 255, 255];

function setPx(x, y, c) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 4;
  buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = c[3];
}

// Rounded-rect background (radius 220) via signed distance
const R = 220;
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const qx = Math.max(R - x, x - (W - 1 - R), 0);
    const qy = Math.max(R - y, y - (H - 1 - R), 0);
    const d = Math.hypot(qx, qy) - R;
    if (d < -0.5) setPx(x, y, BG);
    else if (d < 0.5) setPx(x, y, [BG[0], BG[1], BG[2], Math.round(255 * (0.5 - d))]);
  }
}

// Magnifier: ring centered (445, 445) radius 235 thickness 70 + handle
const CX = 445, CY = 445, RAD = 235, TH = 70;
const hx0 = 615, hy0 = 615, hx1 = 815, hy1 = 815;
const handleHalf = TH / 2;
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const ringD = Math.abs(Math.hypot(x - CX, y - CY) - RAD);
    let inside = ringD <= TH / 2;
    if (!inside) {
      // capsule along handle segment
      const dx = hx1 - hx0, dy = hy1 - hy0;
      const t = Math.max(0, Math.min(1, ((x - hx0) * dx + (y - hy0) * dy) / (dx * dx + dy * dy)));
      const px = hx0 + t * dx, py = hy0 + t * dy;
      inside = Math.hypot(x - px, y - py) <= handleHalf;
    }
    if (inside) {
      // only draw glyph where background exists (rounded corners)
      const qx = Math.max(R - x, x - (W - 1 - R), 0);
      const qy = Math.max(R - y, y - (H - 1 - R), 0);
      if (Math.hypot(qx, qy) - R <= -2) setPx(x, y, FG);
    }
  }
}

// --- PNG encode ---
function crc32(chunk) {
  let c = ~0;
  for (const b of chunk) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const t = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}
// raw scanlines with filter byte 0
const raw = Buffer.alloc(H * (1 + W * 4));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 4)] = 0;
  buf.copy(raw, y * (1 + W * 4) + 1, y * W * 4, (y + 1) * W * 4);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8;  // bit depth
ihdr[9] = 6;  // RGBA
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
mkdirSync("src-tauri/icons", { recursive: true });
writeFileSync("src-tauri/icons/source-icon.png", png);
console.log("wrote src-tauri/icons/source-icon.png", png.length, "bytes");
