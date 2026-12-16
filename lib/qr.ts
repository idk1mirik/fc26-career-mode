// lib/qr.ts — компактный генератор QR-кодов (байтовый режим, коррекция M, версии 1–6: до 106 байт).
// Хватает для ссылки на комнату вида https://домен/multiplayer/ABC123. Без зависимостей, работает офлайн.
// Если текст не помещается — возвращает null (интерфейс просто не покажет QR).

const EC_M: Record<number, { ec: number; blocks: [number, number][] }> = {
  1: { ec: 10, blocks: [[1, 16]] },
  2: { ec: 16, blocks: [[1, 28]] },
  3: { ec: 26, blocks: [[1, 44]] },
  4: { ec: 18, blocks: [[2, 32]] },
  5: { ec: 24, blocks: [[2, 43]] },
  6: { ec: 16, blocks: [[4, 27]] },
};
const dataCodewords = (v: number) => EC_M[v].blocks.reduce((s, [n, d]) => s + n * d, 0);

// ── поле Галуа GF(256), полином 0x11D ──
const EXP = new Array<number>(512); const LOG = new Array<number>(256);
(() => { let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; })();
const mul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);

function rsGenerator(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) { next[j] ^= poly[j]; next[j + 1] ^= mul(poly[j], EXP[i]); }
    poly = next;
  }
  return poly;
}
function rsRemainder(data: number[], degree: number): number[] {
  const gen = rsGenerator(degree);
  const rem = new Array(degree).fill(0);
  for (const b of data) {
    const factor = b ^ (rem.shift() as number);
    rem.push(0);
    for (let i = 0; i < degree; i++) rem[i] ^= mul(gen[i + 1], factor);
  }
  return rem;
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => ((((x * y) % 2) + ((x * y) % 3)) % 2) === 0,
  (x, y) => ((((x + y) % 2) + ((x * y) % 3)) % 2) === 0,
];

function penalty(m: boolean[][]): number {
  const n = m.length; let score = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let a = 0; a < n; a++) {
      let run = 1;
      for (let b = 1; b < n; b++) {
        const cur = pass ? m[b][a] : m[a][b], prev = pass ? m[b - 1][a] : m[a][b - 1];
        if (cur === prev) { run++; if (run === 5) score += 3; else if (run > 5) score += 1; } else run = 1;
      }
      // шаблон, похожий на «глаз»: 1011101 + 4 светлых с любой стороны
      const line = Array.from({ length: n }, (_, b) => (pass ? m[b][a] : m[a][b]));
      for (let b = 0; b + 11 <= n; b++) {
        const s = line.slice(b, b + 11).map(v => (v ? 1 : 0)).join("");
        if (s === "10111010000" || s === "00001011101") score += 40;
      }
    }
  }
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const c = m[y][x]; if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) score += 3; }
  let dark = 0; for (const row of m) for (const v of row) if (v) dark++;
  score += 10 * Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5);
  return score;
}

/** Возвращает матрицу модулей (true — тёмный) или null, если текст слишком длинный. */
export function qrMatrix(text: string): boolean[][] | null {
  const bytes = Array.from(new TextEncoder().encode(text));
  let version = 0;
  for (let v = 1; v <= 6; v++) if (bytes.length <= Math.floor((dataCodewords(v) * 8 - 12) / 8)) { version = v; break; }
  if (!version) return null;

  // 1) биты данных
  const bits: number[] = [];
  const push = (val: number, len: number) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  push(0b0100, 4); push(bytes.length, 8); bytes.forEach(b => push(b, 8));
  const cap = dataCodewords(version) * 8;
  push(0, Math.min(4, cap - bits.length));
  while (bits.length % 8) bits.push(0);
  for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) push(pad, 8);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));

  // 2) блоки + коды коррекции, чересстрочное объединение
  const { ec, blocks } = EC_M[version];
  const dBlocks: number[][] = []; let off = 0;
  for (const [count, len] of blocks) for (let i = 0; i < count; i++) { dBlocks.push(data.slice(off, off + len)); off += len; }
  const eBlocks = dBlocks.map(b => rsRemainder(b, ec));
  const out: number[] = [];
  const maxLen = Math.max(...dBlocks.map(b => b.length));
  for (let i = 0; i < maxLen; i++) for (const b of dBlocks) if (i < b.length) out.push(b[i]);
  for (let i = 0; i < ec; i++) for (const b of eBlocks) out.push(b[i]);

  // 3) служебные элементы
  const size = 17 + 4 * version;
  const mod: boolean[][] = Array.from({ length: size }, () => new Array(size).fill(false));
  const fn: boolean[][] = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x: number, y: number, v: boolean) => { mod[y][x] = v; fn[y][x] = true; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const finder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= size || y >= size) continue;
      const d = Math.max(Math.abs(dx), Math.abs(dy)); set(x, y, d !== 2 && d !== 4);
    }
  };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  if (version >= 2) { const c = size - 7; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(c + dx, c + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }
  const formatBits = (mask: number) => {
    const d = (0 << 3) | mask; let rem = d;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    return ((d << 10) | rem) ^ 0x5412;
  };
  const drawFormat = (mask: number) => {
    const b = formatBits(mask); const bit = (i: number) => ((b >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  };
  drawFormat(0); // резервируем область

  // 4) размещение данных змейкой
  let bi = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j; const upward = ((right + 1) & 2) === 0; const y = upward ? size - 1 - vert : vert;
      if (!fn[y][x] && bi < out.length * 8) { mod[y][x] = ((out[bi >>> 3] >>> (7 - (bi & 7))) & 1) !== 0; bi++; }
    }
  }

  // 5) выбор маски с минимальным штрафом
  let best: boolean[][] | null = null; let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const m = mod.map(r => r.slice());
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && MASKS[mask](x, y)) m[y][x] = !m[y][x];
    const saveMod = mod.map(r => r.slice());
    // формат рисуется поверх копии
    const b = formatBits(mask); const bit = (i: number) => ((b >>> i) & 1) !== 0;
    const sm = (x: number, y: number, v: boolean) => { m[y][x] = v; };
    for (let i = 0; i <= 5; i++) sm(8, i, bit(i));
    sm(8, 7, bit(6)); sm(8, 8, bit(7)); sm(7, 8, bit(8));
    for (let i = 9; i < 15; i++) sm(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) sm(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) sm(8, size - 15 + i, bit(i));
    sm(8, size - 8, true);
    void saveMod;
    const p = penalty(m); if (p < bestScore) { bestScore = p; best = m; }
  }
  return best;
}
