import { u32be, uintBe } from './bytes';

const FOLDER = 0x80000000;

export interface TvfsFile {
  /** 9바이트 키가 있는 곳 */
  source: Uint8Array;
  keyAt: number;
  size: number;
}

/**
 * TVFS(파일 이름 나무) 읽기. 이름은 조각조각 나뉘어 있어 앞에서부터 이어 붙인다.
 * name 은 다음 호출 때 바뀌는 버퍼라 보관하려면 복사해야 한다 (17만 개 이름을 글자로 만들지 않으려고)
 */
export function readTvfs(b: Uint8Array, visit: (name: Uint8Array, file: TvfsFile) => void): void {
  if (u32be(b, 0) !== 0x54564653 /* TVFS */ || b[4] !== 1 || b[6] !== 9) throw new Error('게임 파일 목록의 형식이 달라졌습니다');
  const pathStart = u32be(b, 12);
  const pathSize = u32be(b, 16);
  const vfsStart = u32be(b, 20);
  const cftStart = u32be(b, 28);
  const cftSize = u32be(b, 32);
  const cftBytes = cftSize > 0xffffff ? 4 : cftSize > 0xffff ? 3 : cftSize > 0xff ? 2 : 1;
  const name = new Uint8Array(4096);
  const SLASH = 0x2f;

  const file = (value: number, length: number) => {
    const at = vfsStart + value;
    // 한 파일이 여러 조각(span)인 경우는 D2R 에 없다 (3.4.95032 의 175,815개 모두 하나)
    if (b[at] !== 1) throw new Error('나뉘어 저장된 파일은 읽을 수 없습니다');
    visit(name.subarray(0, length), { source: b, keyAt: cftStart + uintBe(b, at + 9, cftBytes), size: u32be(b, at + 5) });
  };

  const walk = (from: number, end: number, base: number) => {
    let p = from;
    let n = base;
    const slash = () => {
      if (n > 0 && name[n - 1] !== SLASH) name[n++] = SLASH;
    };
    while (p < end) {
      if (b[p] === 0) {
        slash();
        p++;
      }
      if (p < end && b[p] !== 0xff) {
        const length = b[p]!;
        if (n + length + 1 > name.length) throw new Error('게임 파일 이름이 너무 깁니다');
        name.set(b.subarray(p + 1, p + 1 + length), n);
        n += length;
        p += 1 + length;
      }
      let post = false;
      if (p < end && b[p] === 0) {
        post = true;
        p++;
      }
      if (p < end && b[p] === 0xff) {
        const value = u32be(b, p + 1);
        p += 5;
        if (post) slash();
        if (value >= FOLDER) {
          const next = p + (value - FOLDER) - 4;
          if (next > end || next < p) throw new Error('게임 파일 목록이 깨졌습니다');
          walk(p, next, n);
          p = next;
        } else file(value, n);
        n = base;
      } else slash(); // 값이 없으면 폴더 이름이 이어진다
    }
  };
  // 맨 앞의 폴더 표시는 나무 전체를 가리킨다
  walk(b[pathStart] === 0xff ? pathStart + 5 : pathStart, pathStart + pathSize, 0);
}
