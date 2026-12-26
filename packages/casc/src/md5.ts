/** MD5. 받은 데이터가 온전한지 보는 용도 (CASC 는 모든 조각의 이름이 MD5 다). 순수 TS 라 플러그인마다 구현을 넣지 않는다 */
const K = Int32Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0);
const SHIFT = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];

export function md5(data: Uint8Array): Uint8Array {
  const state = new Int32Array([0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476]);
  const whole = data.length - (data.length % 64);
  const words = new Int32Array(16);
  for (let at = 0; at < whole; at += 64) block(state, words, data, at);

  const rest = data.length - whole;
  const tail = new Uint8Array(rest < 56 ? 64 : 128);
  tail.set(data.subarray(whole));
  tail[rest] = 0x80;
  const bits = new DataView(tail.buffer);
  bits.setUint32(tail.length - 8, (data.length * 8) >>> 0, true);
  bits.setUint32(tail.length - 4, Math.floor(data.length / 2 ** 29), true);
  for (let at = 0; at < tail.length; at += 64) block(state, words, tail, at);

  const out = new Uint8Array(16);
  const view = new DataView(out.buffer);
  state.forEach((x, i) => view.setInt32(i * 4, x, true));
  return out;
}

function block(state: Int32Array, w: Int32Array, b: Uint8Array, at: number) {
  for (let i = 0, p = at; i < 16; i++, p += 4) w[i] = b[p]! | (b[p + 1]! << 8) | (b[p + 2]! << 16) | (b[p + 3]! << 24);
  let a = state[0]!;
  let x = state[1]!;
  let c = state[2]!;
  let d = state[3]!;
  for (let i = 0; i < 64; i++) {
    const round = i >> 4;
    let f: number;
    let g: number;
    if (round === 0) {
      f = (x & c) | (~x & d);
      g = i;
    } else if (round === 1) {
      f = (d & x) | (~d & c);
      g = (5 * i + 1) & 15;
    } else if (round === 2) {
      f = x ^ c ^ d;
      g = (3 * i + 5) & 15;
    } else {
      f = c ^ (x | ~d);
      g = (7 * i) & 15;
    }
    const sum = (a + f + K[i]! + w[g]!) | 0;
    const s = SHIFT[round * 4 + (i & 3)]!;
    a = d;
    d = c;
    c = x;
    x = (x + ((sum << s) | (sum >>> (32 - s)))) | 0;
  }
  state[0] = state[0]! + a;
  state[1] = state[1]! + x;
  state[2] = state[2]! + c;
  state[3] = state[3]! + d;
}
