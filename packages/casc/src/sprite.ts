import { u16le, u32le } from './bytes';

export interface Sprite {
  width: number;
  height: number;
  /** 가로로 나란히 놓인 그림 수 */
  frames: number;
  /** 한 점에 4바이트 (빨강·초록·파랑·투명도) */
  rgba: Uint8Array;
}

const HEADER = 40;

/** `.sprite` (SpA1 버전 31 = 압축 안 한 RGBA). 불러오기 화면 몇 장이 쓰는 버전 61(BC3 압축)은 읽지 않는다 */
export function parseSprite(b: Uint8Array): Sprite {
  if (b.length < HEADER || u32le(b, 0) !== 0x31417053 /* SpA1 */) throw new Error('그림 형식이 아닙니다');
  if (u16le(b, 4) !== 31) throw new Error('압축된 그림이라 미리 볼 수 없습니다');
  const width = u32le(b, 8);
  const height = u32le(b, 12);
  const size = width * height * 4;
  if (!size || b.length < HEADER + size) throw new Error('그림 파일이 깨졌습니다');
  return { width, height, frames: Math.max(1, u32le(b, 20)), rgba: b.subarray(HEADER, HEADER + size) };
}
