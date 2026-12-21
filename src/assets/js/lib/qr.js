// QR code generator (ISO/IEC 18004): byte mode, error correction level M,
// versions 1–10 (up to 213 characters, plenty for a page address).

// Level M, per version: [error-correction bytes per block, number of blocks]
const BLOCKS = [null, [10, 1], [16, 1], [26, 1], [18, 2], [24, 2], [16, 4], [18, 4], [22, 4], [22, 5], [26, 5]];
const ALIGNMENT = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];
const bit = (value, i) => ((value >>> i) & 1) === 1;

/** All data + error-correction bytes that fit into a version. */
function totalBytes(version) {
  let bits = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const n = Math.floor(version / 7) + 2;
    bits -= (25 * n - 10) * n - 55;
    if (version >= 7) bits -= 36;
  }
  return bits >> 3;
}
const dataBytes = (version) => totalBytes(version) - BLOCKS[version][0] * BLOCKS[version][1];


// ---------- Reed–Solomon error correction ----------

function multiply(a, b) {
  let result = 0;
  for (let i = 7; i >= 0; i--) result = (result << 1) ^ ((result >>> 7) * 0x11d) ^ (((b >>> i) & 1) * a);
  return result;
}

function divisor(degree) {
  const result = [...Array(degree - 1).fill(0), 1];
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) result[j] = multiply(result[j], root) ^ (result[j + 1] ?? 0);
    root = multiply(root, 2);
  }
  return result;
}

function remainder(data, div) {
  const result = div.map(() => 0);
  for (const byte of data) {
    const factor = byte ^ result.shift();
    result.push(0);
    div.forEach((c, i) => { result[i] ^= multiply(c, factor); });
  }
  return result;
}


// ---------- Text → bytes ----------

function encode(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const countBits = (version) => (version < 10 ? 8 : 16);
  let version = 1;
  while (version < BLOCKS.length && 4 + countBits(version) + bytes.length * 8 > dataBytes(version) * 8) version++;
  if (version === BLOCKS.length) throw new Error('Text is too long for this QR code');

  const bits = [];
  const add = (value, length) => { for (let i = length - 1; i >= 0; i--) bits.push(bit(value, i) ? 1 : 0); };
  add(4, 4);   // byte mode
  add(bytes.length, countBits(version));
  bytes.forEach((b) => add(b, 8));
  const capacity = dataBytes(version) * 8;
  add(0, Math.min(4, capacity - bits.length));
  add(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < capacity; pad ^= 0xec ^ 0x11) add(pad, 8);

  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));

  // Split into blocks, add error correction to each and interleave them
  const [eccLength, count] = BLOCKS[version];
  const total = totalBytes(version);
  const shortBlocks = count - (total % count);
  const shortData = Math.floor(total / count) - eccLength;
  const div = divisor(eccLength);
  const blocks = [];
  for (let i = 0, at = 0; i < count; i++) {
    const length = shortData + (i < shortBlocks ? 0 : 1);
    const chunk = data.slice(at, at + length);
    at += length;
    blocks.push({ data: chunk, ecc: remainder(chunk, div) });
  }
  const result = [];
  for (let i = 0; i <= shortData; i++) for (const b of blocks) if (i < b.data.length) result.push(b.data[i]);
  for (let i = 0; i < eccLength; i++) for (const b of blocks) result.push(b.ecc[i]);
  return { version, codewords: result };
}


// ---------- Bytes → matrix ----------

/** Rows of booleans (true = black). */
export function qrMatrix(text) {
  const { version, codewords } = encode(text);
  const size = version * 4 + 17;
  const grid = Array.from({ length: size }, () => Array(size).fill(false));
  const fixed = Array.from({ length: size }, () => Array(size).fill(false));
  const set = (x, y, dark) => { grid[y][x] = dark; fixed[y][x] = true; };

  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }

  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, ring = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, ring !== 2 && ring !== 4);
    }
  }

  const align = ALIGNMENT[version];
  const last = align.length - 1;
  align.forEach((cy, i) => align.forEach((cx, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;   // finder corners
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));

  const drawFormat = (mask) => {
    let rem = mask;   // level M = 00
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const f = ((mask << 10) | rem) ^ 0x5412;
    for (let i = 0; i <= 5; i++) set(8, i, bit(f, i));
    set(8, 7, bit(f, 6)); set(8, 8, bit(f, 7)); set(7, 8, bit(f, 8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(f, i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(f, i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(f, i));
    set(8, size - 8, true);
  };
  drawFormat(0);   // reserves the cells; the real mask is drawn below

  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const v = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3), b = Math.floor(i / 3);
      set(a, b, bit(v, i)); set(b, a, bit(v, i));
    }
  }

  // Data runs in a zigzag, two columns at a time, from the bottom right
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) for (let j = 0; j < 2; j++) {
      const x = right - j;
      const y = ((right + 1) & 2) === 0 ? size - 1 - step : step;
      if (!fixed[y][x] && i < codewords.length * 8) { grid[y][x] = bit(codewords[i >> 3], 7 - (i & 7)); i++; }
    }
  }

  // Use the mask that is easiest to scan
  const toggle = (mask) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[mask](x, y)) grid[y][x] = !grid[y][x];
  };
  let best = 0, lowest = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    toggle(mask); drawFormat(mask);
    const score = penalty(grid);
    if (score < lowest) { best = mask; lowest = score; }
    toggle(mask);
  }
  toggle(best); drawFormat(best);
  return grid;
}

function penalty(grid) {
  const size = grid.length;
  let score = 0, dark = 0;
  const lines = [...grid, ...grid.map((_, x) => grid.map((row) => row[x]))];
  for (const line of lines) {
    const text = line.map(Number).join('');
    for (const run of text.match(/0{5,}|1{5,}/g) ?? []) score += run.length - 2;
    for (const pattern of ['10111010000', '00001011101']) for (let at = text.indexOf(pattern); at !== -1; at = text.indexOf(pattern, at + 1)) score += 40;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (grid[y][x]) dark++;
    if (x && y && grid[y][x] === grid[y - 1][x] && grid[y][x] === grid[y][x - 1] && grid[y][x] === grid[y - 1][x - 1]) score += 3;
  }
  return score + Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
}

/** Black QR code as an SVG, with the white margin scanners need. */
export function qrSvg(text) {
  const grid = qrMatrix(text);
  const margin = 4;
  const size = grid.length + margin * 2;
  const path = grid.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + margin} ${y + margin}h1v1h-1z` : ''))).join('');
  const label = String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  return `<svg xmlns="http://www.w3.org/2000/svg" class="qr" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="QR: ${label}"><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path fill="#000" d="${path}"/></svg>`;
}
