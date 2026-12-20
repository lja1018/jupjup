import type { ColorRangeRecord, ColorTransformRecord } from '@jupjup/data';

/**
 * 아이템 그림에 색 입히기 — 게임의 HD 인벤토리와 같은 계산.
 * 값은 게임의 globaldatahd.json (item-images.json 의 coloring), 계산식은 게임 셰이더(ps_ui_p.bin)를 옮긴 공개 구현 두 곳
 * (Arakiss/akara, ResurrectedTrader/D2BotNG)이 같은 것을 확인하고 새로 작성했다.
 */
export interface ImageTint extends ColorTransformRecord {
  /** 같은 그림에서 색을 구분하는 값 (캐시용) */
  key: string;
  range: ColorRangeRecord;
}

const f = Math.fround;
const toLinear = (c: number) => (c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number) => (c < 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
/** 색상뿐 아니라 채도·명도도 0 과 1 이 이어진 거리로 잰다 (셰이더 그대로). 경계에 걸린 색이 많아 단정밀도로 비교 */
const inside = (v: number, [center, span]: [number, number]) => {
  const d = f(Math.abs(f(v - f(center))));
  return Math.min(d, f(1 - d)) < f(span);
};

/** 색 하나 (0~255). 범위 밖이면 그대로 */
export function tintColor([r8, g8, b8]: [number, number, number], { range, hsv, tint }: ImageTint): [number, number, number] {
  const r = f(r8 / 255);
  const g = f(g8 / 255);
  const b = f(b8 / 255);
  const max = Math.max(r, g, b);
  const delta = f(max - Math.min(r, g, b));
  const sat = delta ? f(delta / max) : 0;
  let hue = !delta ? 0 : max === r ? (g - b) / delta / 6 : max === g ? (b - r) / delta / 6 + 1 / 3 : (r - g) / delta / 6 + 2 / 3;
  hue = f(hue < 0 ? hue + 1 : hue);
  if (!inside(hue, range.hue) || !inside(sat, range.saturation) || !inside(max, range.value)) return [r8, g8, b8];

  const h = (((hue + hsv[0]) % 1) + 1) % 1;
  const s = sat * (1 + hsv[1]);
  const v = max * (1 + hsv[2]);
  const channel = (n: number, target: number) => {
    const k = (n + h * 6) % 6;
    // 채도가 1 을 넘으면 음수가 될 수 있다
    const linear = toLinear(Math.max(0, v - v * s * Math.max(0, Math.min(k, 4 - k, 1))));
    return Math.round(Math.min(1, toSrgb(linear * (1 + tint[3] * (toLinear(target) - 1)))) * 255);
  };
  return [channel(5, tint[0]), channel(3, tint[1]), channel(1, tint[2])];
}

function crc32(bytes: Uint8Array): number {
  let crc = ~0;
  for (const x of bytes) {
    crc ^= x;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

/** 색표 PNG 의 색표(PLTE)만 바꾼 새 파일 — 픽셀을 풀지 않아서 어느 환경에서나 된다 */
export function tintPng(png: Uint8Array, tint: ImageTint): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(png);
  const view = new DataView(out.buffer);
  // 서명 8바이트 뒤로 [길이 4][이름 4][내용][검사값 4] 가 이어진다
  for (let at = 8; at + 12 <= out.length; at += 12 + view.getUint32(at)) {
    if (String.fromCharCode(...out.subarray(at + 4, at + 8)) !== 'PLTE') continue;
    const end = at + 8 + view.getUint32(at);
    for (let i = at + 8; i < end; i += 3) out.set(tintColor([out[i]!, out[i + 1]!, out[i + 2]!], tint), i);
    view.setUint32(end, crc32(out.subarray(at + 4, end)));
    return out;
  }
  throw new Error('색표가 없는 PNG');
}
