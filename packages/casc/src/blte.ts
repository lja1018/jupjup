import { sameBytes, u32be, uintBe } from './bytes';
import { md5 } from './md5';
import type { CascHost } from './host';

export interface BlteChunk {
  /** 파일(BLTE) 안에서의 위치 */
  start: number;
  /** 압축된 크기 (앞의 종류 1바이트 포함) */
  size: number;
  /** 풀었을 때 크기. 조각표가 없는 파일은 모름 */
  decoded: number | undefined;
  hash: Uint8Array | undefined;
}

export const BLTE_PREFIX = 8;

/** 조각표까지의 길이. 0 = 조각표 없이 조각 하나 */
export function blteHeaderSize(b: Uint8Array): number {
  if (b.length < BLTE_PREFIX || u32be(b, 0) !== 0x424c5445 /* BLTE */) throw new Error('게임 데이터 형식(BLTE)이 아닙니다');
  return u32be(b, 4);
}

/** header = 조각표까지 전부. key = 이 파일의 키(= 조각표의 MD5, 앞부분만 있어도 됨) */
export function parseBlte(header: Uint8Array, key: Uint8Array, totalSize: number): BlteChunk[] {
  const size = blteHeaderSize(header);
  if (!size) return [{ start: BLTE_PREFIX, size: totalSize - BLTE_PREFIX, decoded: undefined, hash: undefined }];
  if (header.length !== size || !sameBytes(md5(header).subarray(0, key.length), key)) throw new Error('받은 데이터가 깨졌습니다 (조각표)');
  const count = uintBe(header, 9, 3);
  if (size !== 12 + count * 24) throw new Error('게임 데이터 조각표의 형식이 달라졌습니다');
  let start = size;
  return Array.from({ length: count }, (_, i) => {
    const at = 12 + i * 24;
    const chunk = { start, size: u32be(header, at), decoded: u32be(header, at + 4), hash: header.slice(at + 8, at + 24) };
    start += chunk.size;
    return chunk;
  });
}

export async function decodeChunk(host: Pick<CascHost, 'inflate'>, data: Uint8Array, chunk: BlteChunk, decodedSize: number): Promise<Uint8Array> {
  if (chunk.hash && !sameBytes(md5(data), chunk.hash)) throw new Error('받은 데이터가 깨졌습니다');
  const mode = String.fromCharCode(data[0] ?? 0);
  if (mode === 'E') throw new Error('암호화된 파일이라 열 수 없습니다');
  if (mode !== 'N' && mode !== 'Z') throw new Error(`모르는 압축 방식입니다 (${mode})`);
  const body = data.subarray(1);
  const out = mode === 'N' ? body : await host.inflate(body, decodedSize);
  if (out.length !== decodedSize) throw new Error('압축을 푼 크기가 다릅니다');
  return out;
}
