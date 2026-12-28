// مولّد QR Code داخلي (وضع Byte، تصحيح خطأ M ثم L عند طول الرابط،
// إصدارات 1–10) — بلا أي مكتبة خارجية أو خدمة إنترنت، حتى يعمل رمز
// التحقق في الشهادة دائمًا ولا يعتمد على رابط صورة خارجي قد ينكسر.
// الخوارزمية قياسية: Reed–Solomon فوق GF(256)، أقنعة تُختار بأقل عقوبة.

type Ecc = "M" | "L";

const ECC_PER_BLOCK: Record<Ecc, number[]> = {
  // الفهرس = الإصدار (0 غير مستخدم)
  M: [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26],
  L: [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18],
};
const NUM_BLOCKS: Record<Ecc, number[]> = {
  M: [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5],
  L: [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4],
};
const REMAINDER_BITS = [0, 0, 7, 7, 7, 7, 7, 0, 0, 0, 0];
const FORMAT_BITS: Record<Ecc, number> = { L: 1, M: 0 };

function rawDataModules(ver: number): number {
  let result = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const numAlign = Math.floor(ver / 7) + 2;
    result -= (25 * numAlign - 10) * numAlign - 55;
    if (ver >= 7) result -= 36;
  }
  return result;
}
const totalCodewords = (ver: number) => Math.floor(rawDataModules(ver) / 8);
const dataCodewords = (ver: number, ecc: Ecc) =>
  totalCodewords(ver) - (ECC_PER_BLOCK[ecc][ver] ?? 0) * (NUM_BLOCKS[ecc][ver] ?? 1);

// ---------- GF(256) و Reed–Solomon ----------
function gfMultiply(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    if (((y >>> i) & 1) !== 0) z ^= x;
  }
  return z & 0xff;
}
function rsDivisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < result.length; j++) {
      result[j] = gfMultiply(result[j] ?? 0, root);
      if (j + 1 < result.length) result[j] = (result[j] ?? 0) ^ (result[j + 1] ?? 0);
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}
function rsRemainder(data: number[], divisor: number[]): number[] {
  const result = new Array<number>(divisor.length).fill(0);
  for (const b of data) {
    const factor = b ^ (result.shift() ?? 0);
    result.push(0);
    divisor.forEach((coef, i) => {
      result[i] = (result[i] ?? 0) ^ gfMultiply(coef, factor);
    });
  }
  return result;
}

// ---------- ترميز البيانات ----------
function encodeDataCodewords(bytes: number[], ver: number, ecc: Ecc): number[] | null {
  const capacityBits = dataCodewords(ver, ecc) * 8;
  const lengthBits = ver <= 9 ? 8 : 16;
  if (4 + lengthBits + bytes.length * 8 > capacityBits) return null;
  const bits: number[] = [];
  const push = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  push(0x4, 4);
  push(bytes.length, lengthBits);
  for (const b of bytes) push(b, 8);
  push(0, Math.min(4, capacityBits - bits.length));
  push(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < capacityBits; pad ^= 0xec ^ 0x11) push(pad, 8);
  const out: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | (bits[i + j] ?? 0);
    out.push(byte);
  }
  return out;
}

function addEccAndInterleave(data: number[], ver: number, ecc: Ecc): number[] {
  const numBlocks = NUM_BLOCKS[ecc][ver] ?? 1;
  const ecLen = ECC_PER_BLOCK[ecc][ver] ?? 0;
  const raw = totalCodewords(ver);
  const shortBlockLen = Math.floor(raw / numBlocks);
  const longBlocks = raw % numBlocks;
  const divisor = rsDivisor(ecLen);
  const blocks: number[][] = [];
  let k = 0;
  for (let i = 0; i < numBlocks; i++) {
    const datLen = shortBlockLen - ecLen + (i >= numBlocks - longBlocks ? 1 : 0);
    const block = data.slice(k, k + datLen);
    k += datLen;
    const eccBytes = rsRemainder(block, divisor);
    // الكتل القصيرة تأخذ بايت حشو صفريًا بين البيانات وتصحيح الخطأ
    // لتتساوى أطوال الكتل قبل التشابك، ويُتخطى موضعه عند التشابك.
    if (i < numBlocks - longBlocks) block.push(0);
    blocks.push([...block, ...eccBytes]);
  }
  const result: number[] = [];
  const maxLen = Math.max(...blocks.map((b) => b.length));
  for (let i = 0; i < maxLen; i++) {
    blocks.forEach((block, j) => {
      // الكتل القصيرة تتخطى موضع حشو واحد قبل قسم تصحيح الخطأ
      if (i !== shortBlockLen - ecLen || j >= numBlocks - longBlocks) {
        if (i < block.length) result.push(block[i] ?? 0);
      }
    });
  }
  return result;
}

// ---------- رسم المصفوفة ----------
class QrMatrix {
  size: number;
  modules: boolean[][];
  isFunction: boolean[][];
  constructor(ver: number) {
    this.size = ver * 4 + 17;
    this.modules = Array.from({ length: this.size }, () => new Array<boolean>(this.size).fill(false));
    this.isFunction = Array.from({ length: this.size }, () => new Array<boolean>(this.size).fill(false));
  }
  set(x: number, y: number, dark: boolean) {
    if (x >= 0 && x < this.size && y >= 0 && y < this.size) {
      (this.modules[y] as boolean[])[x] = dark;
      (this.isFunction[y] as boolean[])[x] = true;
    }
  }
  drawFunctionPatterns(ver: number) {
    const { size } = this;
    for (let i = 0; i < size; i++) {
      this.set(6, i, i % 2 === 0);
      this.set(i, 6, i % 2 === 0);
    }
    const finder = (x: number, y: number) => {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const dist = Math.max(Math.abs(dx), Math.abs(dy));
          const xx = x + dx; const yy = y + dy;
          if (xx >= 0 && xx < size && yy >= 0 && yy < size) {
            this.set(xx, yy, dist !== 2 && dist !== 4);
          }
        }
      }
    };
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    const align = alignmentPositions(ver);
    for (const y of align) {
      for (const x of align) {
        if (!((x === align[0] && y === align[0])
          || (x === align[0] && y === align[align.length - 1])
          || (x === align[align.length - 1] && y === align[0]))) {
          for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
              this.set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
            }
          }
        }
      }
    }
    this.drawFormatBits(0, "M");
    if (ver >= 7) this.drawVersionBits(ver);
  }
  drawFormatBits(mask: number, ecc: Ecc) {
    const data = (FORMAT_BITS[ecc] << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;
    const { size } = this;
    const get = (i: number) => ((bits >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) this.set(8, i, get(i));
    this.set(8, 7, get(6));
    this.set(8, 8, get(7));
    this.set(7, 8, get(8));
    for (let i = 9; i < 15; i++) this.set(14 - i, 8, get(i));
    for (let i = 0; i < 8; i++) this.set(size - 1 - i, 8, get(i));
    for (let i = 8; i < 15; i++) this.set(8, size - 15 + i, get(i));
    this.set(8, size - 8, true);
  }
  drawVersionBits(ver: number) {
    let rem = ver;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (ver << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) !== 0;
      this.set(this.size - 11 + (i % 3), Math.floor(i / 3), dark);
      this.set(Math.floor(i / 3), this.size - 11 + (i % 3), dark);
    }
  }
  placeData(codewords: number[], ver: number) {
    const bits: number[] = [];
    for (const b of codewords) for (let i = 7; i >= 0; i--) bits.push((b >>> i) & 1);
    for (let i = 0; i < (REMAINDER_BITS[ver] ?? 0); i++) bits.push(0);
    let idx = 0;
    const { size } = this;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (!(this.isFunction[y] as boolean[])[x] && idx < bits.length) {
            (this.modules[y] as boolean[])[x] = bits[idx] === 1;
            idx++;
          }
        }
      }
    }
  }
  applyMask(mask: number) {
    const { size } = this;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if ((this.isFunction[y] as boolean[])[x]) continue;
        let invert = false;
        switch (mask) {
          case 0: invert = (x + y) % 2 === 0; break;
          case 1: invert = y % 2 === 0; break;
          case 2: invert = x % 3 === 0; break;
          case 3: invert = (x + y) % 3 === 0; break;
          case 4: invert = (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0; break;
          case 5: { const p = x * y; invert = p % 2 + p % 3 === 0; break; }
          case 6: { const p = x * y; invert = (p % 2 + p % 3) % 2 === 0; break; }
          case 7: invert = ((x + y) % 2 + (x * y) % 3) % 2 === 0; break;
        }
        if (invert) (this.modules[y] as boolean[])[x] = !(this.modules[y] as boolean[])[x];
      }
    }
  }
  penalty(): number {
    const { size, modules } = this;
    let result = 0;
    const runHistory = new Array<number>(7).fill(0);
    const finderPenaltyCount = (hist: number[]): number => {
      const n = hist[1] ?? 0;
      const core = n > 0 && (hist[2] ?? 0) === n && (hist[3] ?? 0) === n * 3
        && (hist[4] ?? 0) === n && (hist[5] ?? 0) === n;
      return (core && (hist[0] ?? 0) >= n * 4 && (hist[6] ?? 0) >= n ? 1 : 0)
        + (core && (hist[6] ?? 0) >= n * 4 && (hist[0] ?? 0) >= n ? 1 : 0);
    };
    const finderPenaltyTerminate = (runColor: boolean, runLen: number, hist: number[]): number => {
      if (runColor) {
        hist.pop(); hist.unshift(runLen);
        return finderPenaltyCount(hist);
      }
      const n = runLen + size;
      hist.pop(); hist.unshift(n);
      return finderPenaltyCount(hist);
    };
    // صفوف
    for (let y = 0; y < size; y++) {
      let runColor = false; let runLen = 0;
      runHistory.fill(0);
      for (let x = 0; x < size; x++) {
        const dark = (modules[y] as boolean[])[x] ?? false;
        if (dark === runColor) {
          runLen++;
          if (runLen === 5) result += 3;
          else if (runLen > 5) result += 1;
        } else {
          runHistory.pop(); runHistory.unshift(runLen);
          if (!runColor) result += finderPenaltyCount(runHistory) * 40;
          runColor = dark; runLen = 1;
        }
      }
      result += finderPenaltyTerminate(runColor, runLen, runHistory) * 40;
    }
    // أعمدة
    for (let x = 0; x < size; x++) {
      let runColor = false; let runLen = 0;
      runHistory.fill(0);
      for (let y = 0; y < size; y++) {
        const dark = (modules[y] as boolean[])[x] ?? false;
        if (dark === runColor) {
          runLen++;
          if (runLen === 5) result += 3;
          else if (runLen > 5) result += 1;
        } else {
          runHistory.pop(); runHistory.unshift(runLen);
          if (!runColor) result += finderPenaltyCount(runHistory) * 40;
          runColor = dark; runLen = 1;
        }
      }
      result += finderPenaltyTerminate(runColor, runLen, runHistory) * 40;
    }
    // مربعات 2×2
    for (let y = 0; y < size - 1; y++) {
      for (let x = 0; x < size - 1; x++) {
        const c = (modules[y] as boolean[])[x];
        if (c === (modules[y] as boolean[])[x + 1]
          && c === (modules[y + 1] as boolean[])[x]
          && c === (modules[y + 1] as boolean[])[x + 1]) result += 3;
      }
    }
    // توازن الأسود/الأبيض
    const dark = modules.flat().filter(Boolean).length;
    const total = size * size;
    const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    result += Math.max(0, k) * 10;
    return result;
  }
}

function alignmentPositions(ver: number): number[] {
  if (ver === 1) return [];
  const num = Math.floor(ver / 7) + 2;
  const step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (num * 2 - 2)) * 2;
  const result = [6];
  for (let pos = ver * 4 + 10; result.length < num; pos -= step) {
    result.splice(1, 0, pos);
  }
  return result;
}

/**
 * يولّد مصفوفة QR (true = وحدة داكنة) أو null إن تجاوز النص سعة الإصدار 10.
 * جرّب M أولًا لمتانة الطباعة، ثم L للروابط الطويلة.
 */
export function qrModules(text: string): boolean[][] | null {
  const bytes = [...new TextEncoder().encode(text)];
  for (const ecc of ["M", "L"] as Ecc[]) {
    for (let ver = 1; ver <= 10; ver++) {
      const data = encodeDataCodewords(bytes, ver, ecc);
      if (!data) continue;
      const codewords = addEccAndInterleave(data, ver, ecc);
      let best: boolean[][] | null = null;
      let bestPenalty = Infinity;
      for (let mask = 0; mask < 8; mask++) {
        const qr = new QrMatrix(ver);
        qr.drawFunctionPatterns(ver);
        qr.placeData(codewords, ver);
        qr.applyMask(mask);
        qr.drawFormatBits(mask, ecc);
        const p = qr.penalty();
        if (p < bestPenalty) {
          bestPenalty = p;
          best = qr.modules.map((row) => [...row]);
        }
      }
      return best;
    }
  }
  return null;
}
