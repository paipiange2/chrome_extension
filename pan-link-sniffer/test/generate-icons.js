const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Minimal PNG generator using zlib
function createPNG(width, height, pixelFn) {
  const rowSize = width * 4;
  const rawData = Buffer.alloc((rowSize + 1) * height);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * (rowSize + 1);
    rawData[rowOffset] = 0; // Filter type: None
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = pixelFn(x, y, width, height);
      const pixelOffset = rowOffset + 1 + x * 4;
      rawData[pixelOffset] = r;
      rawData[pixelOffset + 1] = g;
      rawData[pixelOffset + 2] = b;
      rawData[pixelOffset + 3] = a;
    }
  }

  const deflated = zlib.deflateSync(rawData);

  function makeChunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    const crc = crc32(Buffer.concat([typeBuf, data]));
    crcBuf.writeUInt32BE(crc >>> 0, 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  // Precomputed CRC table
  const crcTable = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      if (c & 1) c = 0xedb88320 ^ (c >>> 1);
      else c = c >>> 1;
    }
    crcTable[n] = c;
  }

  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const ihdrChunk = makeChunk('IHDR', ihdr);
  const idatChunk = makeChunk('IDAT', deflated);
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

// Generate icon pixel
function panIconPixel(x, y, w, h) {
  // Normalized coords 0 to 1
  const nx = x / (w - 1);
  const ny = y / (h - 1);

  // Rounded rectangle background (radius ~ 22% of size)
  const r = 0.22;
  const dx = Math.max(0, Math.max(r - nx, nx - (1 - r)));
  const dy = Math.max(0, Math.max(r - ny, ny - (1 - r)));
  const dist = Math.hypot(dx, dy);

  if (dist > r) {
    return [0, 0, 0, 0]; // transparent outside rounded rect
  }

  // Anti-aliasing border
  let bgAlpha = 255;
  if (dist > r - 0.03) {
    bgAlpha = Math.max(0, Math.min(255, Math.round((r - dist) / 0.03 * 255)));
  }

  // Background gradient: from Vibrant Blue (#2563EB) to Sky Cyan (#06B6D4)
  const gradT = (nx + ny) * 0.5;
  const bgR = Math.round(37 * (1 - gradT) + 6 * gradT);
  const bgG = Math.round(99 * (1 - gradT) + 182 * gradT);
  const bgB = Math.round(235 * (1 - gradT) + 212 * gradT);

  // Cloud shape in center
  // Center is (0.5, 0.48), scaled coordinates
  const cx = (nx - 0.5) / 0.35;
  const cy = (ny - 0.48) / 0.35;

  // Cloud composed of 3 circles and a flat bottom
  // Center circle: (0, -0.15), r = 0.42
  // Left circle: (-0.35, 0.05), r = 0.3
  // Right circle: (0.35, 0.05), r = 0.32
  // Bottom box: x in [-0.35, 0.35], y in [0.05, 0.35]
  const dCenter = Math.hypot(cx, cy + 0.12);
  const dLeft = Math.hypot(cx + 0.32, cy - 0.08);
  const dRight = Math.hypot(cx - 0.32, cy - 0.08);
  const inBottomBox = cx >= -0.32 && cx <= 0.32 && cy >= -0.05 && cy <= 0.32;

  let inCloud = dCenter <= 0.42 || dLeft <= 0.32 || dRight <= 0.32 || inBottomBox;

  // Inner arrow / link symbol inside cloud:
  // An upward-pointing arrow or link symbol
  // Arrow: head from cy -0.05 to cy +0.1, stem cy 0.05 to 0.22
  const inArrowStem = Math.abs(cx) <= 0.08 && cy >= -0.05 && cy <= 0.22;
  const inArrowHead = cy >= -0.22 && cy <= -0.05 && Math.abs(cx) <= (cy + 0.22) * 1.0;

  const inArrow = inArrowStem || inArrowHead;

  if (inArrow && inCloud) {
    // Arrow color: Vibrant blue (#2563eb)
    return [37, 99, 235, bgAlpha];
  }

  if (inCloud) {
    // Cloud color: Pure white
    return [255, 255, 255, bgAlpha];
  }

  return [bgR, bgG, bgB, bgAlpha];
}

const sizes = [16, 32, 48, 128];
const iconsDir = path.join(__dirname, '..', 'icons');

sizes.forEach(size => {
  const buf = createPNG(size, size, panIconPixel);
  const filePath = path.join(iconsDir, `icon${size}.png`);
  fs.writeFileSync(filePath, buf);
  console.log(`Generated: icon${size}.png (${buf.length} bytes)`);
});
