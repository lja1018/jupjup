import { fromHex, sameBytes, u32le, uintBe } from './bytes';
import { md5 } from './md5';

const FOOTER = 28;
/** 파일 목록(TVFS)이 쓰는 키 길이. 전체 키는 16바이트 */
export const SHORT_KEY = 9;

/** 묶음 하나가 아니라 파일 하나로 올라가 있는 것 (주소 = 전체 키) */
export const LOOSE = 0xffff;
/** 이름은 있는데 어디 있는지 목록에 없는 파일. 하나 때문에 화면 전체를 못 쓰지 않게, 읽을 때만 실패한다 */
export const MISSING = 0xfffe;

/** 묶음 index 들을 모은 표: 짧은 키 → 전체 키·위치. 항목이 28만 개라 Map 대신 배열 한 벌에 담는다 (메모리) */
export class ArchiveTable {
  private count = 0;
  private readonly slots: Int32Array;
  private readonly mask: number;
  readonly keys: Uint8Array;
  readonly archive: Uint16Array;
  readonly offset: Uint32Array;
  readonly size: Uint32Array;

  constructor(capacity: number) {
    const slots = 2 ** Math.ceil(Math.log2(Math.max(16, capacity * 2)));
    this.slots = new Int32Array(slots).fill(-1);
    this.mask = slots - 1;
    this.keys = new Uint8Array(capacity * 16);
    this.archive = new Uint16Array(capacity);
    this.offset = new Uint32Array(capacity);
    this.size = new Uint32Array(capacity);
  }

  add(source: Uint8Array, at: number, archive: number, offset: number, size: number): void {
    const slot = this.slot(source, at);
    if (this.slots[slot] !== -1) return; // 같은 내용이 여러 묶음에 있으면 처음 것
    const i = this.count++;
    this.slots[slot] = i;
    this.keys.set(source.subarray(at, at + 16), i * 16);
    this.archive[i] = archive;
    this.offset[i] = offset;
    this.size[i] = size;
  }

  /** 짧은 키의 항목 번호 (없으면 -1) */
  find(source: Uint8Array, at: number): number {
    return this.slots[this.slot(source, at)]!;
  }

  /** 키가 이미 고르게 흩어진 값(MD5)이라 앞 4바이트를 그대로 해시로 쓴다 */
  private slot(b: Uint8Array, at: number): number {
    let slot = (b[at]! | (b[at + 1]! << 8) | (b[at + 2]! << 16) | (b[at + 3]! << 24)) & this.mask;
    for (; ; slot = (slot + 1) & this.mask) {
      const i = this.slots[slot]!;
      if (i === -1) return slot;
      let k = 0;
      while (k < SHORT_KEY && this.keys[i * 16 + k] === b[at + k]) k++;
      if (k === SHORT_KEY) return slot;
    }
  }
}

interface IndexLayout {
  count: number;
  blockSize: number;
  offsetBytes: number;
  entrySize: number;
}

/** 끝의 28바이트: 목차 해시 8 · 버전 1 · 0 2 · 블록 KB 1 · 위치 1 · 크기 1 · 키 1 · 해시 길이 1 · 항목 수 4(LE) · 해시 8 */
export function readIndexLayout(b: Uint8Array): IndexLayout {
  const f = b.length - FOOTER;
  const [version, , , blockKb, offsetBytes, sizeBytes, keyBytes, hashBytes] = b.subarray(f + 8, f + 16);
  if (f < 0 || version !== 1 || sizeBytes !== 4 || keyBytes !== 16 || hashBytes !== 8 || !blockKb || (offsetBytes !== 4 && offsetBytes !== 0)) throw new Error('묶음 목록의 형식이 달라졌습니다');
  return { count: u32le(b, f + 16), blockSize: blockKb * 1024, offsetBytes, entrySize: 20 + offsetBytes };
}

/** name = 이 index 의 이름 (끝 28바이트의 MD5). 목차·블록의 해시까지 확인한다 */
export function verifyIndex(b: Uint8Array, name: string): void {
  const { count, blockSize, entrySize } = readIndexLayout(b);
  const blocks = Math.ceil(count / Math.floor(blockSize / entrySize));
  const toc = b.subarray(blocks * blockSize, b.length - FOOTER);
  const same = (data: Uint8Array, hash: Uint8Array) => sameBytes(md5(data).subarray(0, hash.length), hash);
  let ok = toc.length === blocks * 24 && same(b.subarray(-FOOTER), fromHex(name)) && same(toc, b.subarray(b.length - FOOTER, b.length - FOOTER + 8));
  for (let i = 0; ok && i < blocks; i++) ok = same(b.subarray(i * blockSize, (i + 1) * blockSize), toc.subarray(blocks * 16 + i * 8, blocks * 16 + i * 8 + 8));
  if (!ok) throw new Error('받은 묶음 목록이 깨졌습니다');
}

/** archive = 묶음 번호, 파일 하나씩 올라간 것의 목록(file-index)이면 LOOSE */
export function addIndex(table: ArchiveTable, b: Uint8Array, archive: number): void {
  const { count, blockSize, offsetBytes, entrySize } = readIndexLayout(b);
  const perBlock = Math.floor(blockSize / entrySize);
  for (let i = 0; i < count; i++) {
    const at = Math.floor(i / perBlock) * blockSize + (i % perBlock) * entrySize;
    table.add(b, at, archive, uintBe(b, at + 20, offsetBytes), uintBe(b, at + 16, 4));
  }
}
