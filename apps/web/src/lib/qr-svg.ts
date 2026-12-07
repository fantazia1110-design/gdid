/**
 * Pure TypeScript ISO/IEC 18004 QR Code Matrix Generator (100% offline, zero dependencies).
 * Supports Byte mode (UTF-8), Error Correction Level L, Versions 1..10 (up to 271 bytes).
 */

interface QrVersionSpec {
  version: number;
  size: number;
  totalDataCodewords: number;
  ecPerBlock: number;
  blocks: Array<{ count: number; dataCodewords: number }>;
  alignments: number[];
}

// ISO/IEC 18004 Table 9 — Error Correction Level L (Versions 1..10)
const VERSION_SPECS_L: QrVersionSpec[] = [
  { version: 1, size: 21, totalDataCodewords: 19, ecPerBlock: 7, blocks: [{ count: 1, dataCodewords: 19 }], alignments: [] },
  { version: 2, size: 25, totalDataCodewords: 34, ecPerBlock: 10, blocks: [{ count: 1, dataCodewords: 34 }], alignments: [6, 18] },
  { version: 3, size: 29, totalDataCodewords: 55, ecPerBlock: 15, blocks: [{ count: 1, dataCodewords: 55 }], alignments: [6, 22] },
  { version: 4, size: 33, totalDataCodewords: 80, ecPerBlock: 20, blocks: [{ count: 1, dataCodewords: 80 }], alignments: [6, 26] },
  { version: 5, size: 37, totalDataCodewords: 108, ecPerBlock: 26, blocks: [{ count: 1, dataCodewords: 108 }], alignments: [6, 30] },
  { version: 6, size: 41, totalDataCodewords: 136, ecPerBlock: 18, blocks: [{ count: 2, dataCodewords: 68 }], alignments: [6, 34] },
  { version: 7, size: 45, totalDataCodewords: 156, ecPerBlock: 20, blocks: [{ count: 2, dataCodewords: 78 }], alignments: [6, 22, 38] },
  { version: 8, size: 49, totalDataCodewords: 194, ecPerBlock: 24, blocks: [{ count: 2, dataCodewords: 97 }], alignments: [6, 24, 42] },
  { version: 9, size: 53, totalDataCodewords: 232, ecPerBlock: 30, blocks: [{ count: 2, dataCodewords: 116 }], alignments: [6, 26, 46] },
  {
    version: 10,
    size: 57,
    totalDataCodewords: 274,
    ecPerBlock: 18,
    blocks: [
      { count: 2, dataCodewords: 68 },
      { count: 2, dataCodewords: 69 },
    ],
    alignments: [6, 28, 50],
  },
];

// Precomputed Version info bits (for versions 7..10)
const VERSION_INFO_BITS: Record<number, number> = {
  7: 0x07c94,
  8: 0x085bc,
  9: 0x09a99,
  10: 0x0a4d3,
};

// Precomputed 15-bit Format info strings for EC Level L (01) and masks 0..7 (XOR 0x5412 applied)
const FORMAT_INFO_L: number[] = [
  0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976,
];

// GF(256) arithmetic with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function utf8Bytes(text: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text);
  }
  return Uint8Array.from(Buffer.from(text, 'utf8'));
}

function selectVersion(byteLen: number): QrVersionSpec {
  for (const spec of VERSION_SPECS_L) {
    const countBits = spec.version <= 9 ? 8 : 16;
    const overheadBits = 4 + countBits;
    const capacityBytes = Math.floor((spec.totalDataCodewords * 8 - overheadBits) / 8);
    if (byteLen <= capacityBytes) return spec;
  }
  return VERSION_SPECS_L[VERSION_SPECS_L.length - 1];
}

function buildCodewords(bytes: Uint8Array, spec: QrVersionSpec): number[] {
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  // Mode indicator: Byte mode = 0100
  pushBits(0b0100, 4);
  const countBits = spec.version <= 9 ? 8 : 16;
  const maxBytes = Math.floor((spec.totalDataCodewords * 8 - (4 + countBits)) / 8);
  const clipped = bytes.slice(0, maxBytes);
  pushBits(clipped.length, countBits);
  for (let i = 0; i < clipped.length; i++) pushBits(clipped[i], 8);

  const totalBits = spec.totalDataCodewords * 8;
  // Terminator (up to 4 zeros)
  for (let i = 0; i < 4 && bits.length < totalBits; i++) bits.push(0);
  // Pad to byte boundary
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    dataCw.push(b);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataCw.length < spec.totalDataCodewords) {
    dataCw.push(padBytes[padIdx & 1]);
    padIdx += 1;
  }

  // Split into RS blocks & compute ECC
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (const grp of spec.blocks) {
    for (let c = 0; c < grp.count; c++) {
      const slice = Uint8Array.from(dataCw.slice(offset, offset + grp.dataCodewords));
      offset += grp.dataCodewords;
      dataBlocks.push(slice);
      ecBlocks.push(rsComputeEcc(slice, spec.ecPerBlock));
    }
  }

  // Interleave data codewords, then EC codewords
  const out: number[] = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) out.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const blk of ecBlocks) {
      out.push(blk[i]);
    }
  }
  return out;
}

function maskCondition(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function applyFormatAndVersion(mat: Uint8Array[], size: number, version: number, mask: number) {
  const fmt = FORMAT_INFO_L[mask];
  // Top-left format bits
  for (let i = 0; i <= 5; i++) mat[8][i] = (fmt >>> (14 - i)) & 1;
  mat[8][7] = (fmt >>> 8) & 1;
  mat[8][8] = (fmt >>> 7) & 1;
  mat[7][8] = (fmt >>> 6) & 1;
  for (let i = 9; i <= 14; i++) mat[14 - i][8] = (fmt >>> (14 - i)) & 1;

  // Bottom-left & top-right format bits
  for (let i = 0; i <= 6; i++) mat[size - 1 - i][8] = (fmt >>> (14 - i)) & 1;
  for (let i = 7; i <= 14; i++) mat[8][size - 15 + i] = (fmt >>> (14 - i)) & 1;

  // Dark module
  mat[size - 8][8] = 1;

  // Version info (versions 7+)
  const vBits = VERSION_INFO_BITS[version];
  if (vBits !== undefined) {
    for (let i = 0; i < 18; i++) {
      const bit = (vBits >>> i) & 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      mat[a][b] = bit;
      mat[b][a] = bit;
    }
  }
}

function penaltyScore(mat: Uint8Array[], size: number): number {
  let score = 0;
  // Rule 1: adjacent same-color runs >= 5
  for (let r = 0; r < size; r++) {
    let runH = 1;
    let runV = 1;
    for (let c = 1; c < size; c++) {
      if (mat[r][c] === mat[r][c - 1]) {
        runH++;
        if (runH === 5) score += 3;
        else if (runH > 5) score += 1;
      } else runH = 1;

      if (mat[c][r] === mat[c - 1][r]) {
        runV++;
        if (runV === 5) score += 3;
        else if (runV > 5) score += 1;
      } else runV = 1;
    }
  }
  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = mat[r][c];
      if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) score += 3;
    }
  }
  // Rule 4: dark ratio balance
  let dark = 0;
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) dark += mat[r][c];
  const pct = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

export interface QrMatrix {
  version: number;
  size: number;
  modules: boolean[][];
}

export function generateQrMatrix(text: string): QrMatrix {
  const bytes = utf8Bytes(text || ' ');
  const spec = selectVersion(bytes.length);
  const size = spec.size;
  const codewords = buildCodewords(bytes, spec);

  const base: Uint8Array[] = Array.from({ length: size }, () => new Uint8Array(size));
  const reserved: Uint8Array[] = Array.from({ length: size }, () => new Uint8Array(size));

  const setFixed = (r: number, c: number, val: number) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    base[r][c] = val;
    reserved[r][c] = 1;
  };

  // Finder patterns + 1-module white separator
  const drawFinder = (tr: number, tc: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFixed(tr + dr, tc + dc, inOuter && (onBorder || inCenter) ? 1 : 0);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFixed(6, i, i % 2 === 0 ? 1 : 0);
    setFixed(i, 6, i % 2 === 0 ? 1 : 0);
  }

  // Alignment patterns
  const pos = spec.alignments;
  for (const ar of pos) {
    for (const ac of pos) {
      if (reserved[ar][ac]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFixed(ar + dr, ac + dc, dark ? 1 : 0);
        }
      }
    }
  }

  // Reserve format info areas & dark module
  for (let i = 0; i <= 8; i++) {
    reserved[8][i] = 1;
    reserved[i][8] = 1;
  }
  for (let i = size - 8; i < size; i++) {
    reserved[8][i] = 1;
    reserved[i][8] = 1;
  }
  setFixed(size - 8, 8, 1);

  // Reserve version info areas (versions 7+)
  if (spec.version >= 7) {
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 3; j++) {
        reserved[i][size - 11 + j] = 1;
        reserved[size - 11 + j][i] = 1;
      }
    }
  }

  // Place data bits in standard 2-column upward/downward zigzag
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col -= 1; // skip vertical timing column
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = col - dx;
        if (reserved[row][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          const cw = codewords[bitIdx >>> 3];
          bit = (cw >>> (7 - (bitIdx & 7))) & 1;
          bitIdx += 1;
        }
        base[row][c] = bit;
      }
    }
    upward = !upward;
  }

  // Choose lowest-penalty mask 0..7
  let bestMask = 0;
  let bestScore = Infinity;
  let bestMat = base;
  for (let mask = 0; mask < 8; mask++) {
    const cand = base.map((row) => row.slice());
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!reserved[r][c] && maskCondition(mask, r, c)) {
          cand[r][c] ^= 1;
        }
      }
    }
    applyFormatAndVersion(cand, size, spec.version, mask);
    const sc = penaltyScore(cand, size);
    if (sc < bestScore) {
      bestScore = sc;
      bestMask = mask;
      bestMat = cand;
    }
  }
  void bestMask;

  return {
    version: spec.version,
    size,
    modules: bestMat.map((row) => Array.from(row, (v) => v === 1)),
  };
}

/**
 * Generates compact SVG `<path>` string representing all dark QR modules (fast rendering, crisp at any DPI).
 */
export function buildQrSvgPath(matrix: QrMatrix): string {
  const parts: string[] = [];
  for (let r = 0; r < matrix.size; r++) {
    const row = matrix.modules[r];
    let c = 0;
    while (c < matrix.size) {
      if (!row[c]) {
        c++;
        continue;
      }
      const start = c;
      while (c < matrix.size && row[c]) c++;
      parts.push(`M${start},${r}h${c - start}v1h-${c - start}z`);
    }
  }
  return parts.join('');
}
