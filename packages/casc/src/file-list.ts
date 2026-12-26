import { ascii, asciiBytes, concat, u32le } from './bytes';
import { MISSING } from './archive-index';
import type { GameVersion } from './config';

const SLASH = 0x2f;

/** 화면·저장에 쓰는 경로: 게임 데이터의 `data:data/global/…` 은 `data/global/…` 로 */
export function gamePath(name: string): string {
  return name.toLowerCase().replaceAll('\\', '/').replace(/^data:/, '').replaceAll(':', '/').replace(/\/+/g, '/');
}

export interface FileListMeta extends GameVersion {
  archives: string[];
}

export interface Folder {
  /** 끝에 '/' 가 붙은 전체 경로 */
  path: string;
  name: string;
  count: number;
}

/** 목록 캐시의 형식이 바뀌면 올린다 (옛 캐시는 버리고 다시 받는다) */
const FORMAT = 1;
const MAGIC = 0x4c434a4a;

/**
 * 게임 파일 목록 (경로 순). 17만 개를 객체로 만들면 수십 MB 가 되어 Raycast 확장 메모리를 압박하므로
 * 이름은 바이트 한 덩어리, 나머지는 숫자 배열로 두고 번호로 가리킨다. 캐시 파일도 같은 모양 그대로다
 */
export class FileList {
  constructor(
    readonly meta: FileListMeta,
    private readonly names: Uint8Array,
    /** 이름의 시작 위치 (length + 1 개) */
    private readonly starts: Uint32Array,
    readonly size: Uint32Array,
    /** 묶음 번호 (LOOSE = 파일 하나로 올라감) */
    readonly archive: Uint16Array,
    readonly offset: Uint32Array,
    /** 압축된 크기 */
    readonly packed: Uint32Array,
    /** 16바이트씩 */
    readonly keys: Uint8Array,
  ) {}

  get length(): number {
    return this.size.length;
  }

  path(i: number): string {
    return ascii(this.names, this.starts[i]!, this.starts[i + 1]!);
  }

  key(i: number): Uint8Array {
    return this.keys.subarray(i * 16, i * 16 + 16);
  }

  /** 경로로 찾기 (없으면 -1) */
  find(path: string): number {
    const i = this.lowerBound(asciiBytes(path));
    return i < this.length && this.path(i) === path ? i : -1;
  }

  totalSize(files: ArrayLike<number>): number {
    let n = 0;
    for (let k = 0; k < files.length; k++) n += this.size[files[k]!]!;
    return n;
  }

  /** folder('' 또는 '/' 로 끝남) 아래 전부의 [시작, 끝) 번호 */
  range(folder: string): [number, number] {
    if (!folder) return [0, this.length];
    const prefix = asciiBytes(folder);
    const end = prefix.slice();
    end[end.length - 1]!++;
    return [this.lowerBound(prefix), this.lowerBound(end)];
  }

  /** folder 바로 아래의 폴더와 파일 */
  children(folder: string): { folders: Folder[]; files: number[] } {
    const folders: Folder[] = [];
    const files: number[] = [];
    const [from, to] = this.range(folder);
    for (let i = from; i < to; ) {
      const start = this.starts[i]! + folder.length;
      const slash = this.names.subarray(start, this.starts[i + 1]!).indexOf(SLASH);
      if (slash < 0) {
        files.push(i++);
        continue;
      }
      const name = ascii(this.names, start, start + slash);
      const path = `${folder}${name}/`;
      const next = this.range(path)[1];
      folders.push({ path, name, count: next - i });
      i = next;
    }
    return { folders, files };
  }

  /**
   * 띄어 쓴 낱말이 경로에 모두 들어간 파일. 파일 이름이 정확히 같은 것 → 이름에 모두 들어간 것 → 폴더 이름까지 봐서 맞는 것 순.
   * `*.txt` 처럼 쓴 별표는 떼고 본다
   */
  search(query: string, folder = ''): number[] {
    const words = gamePath(query.trim()).split(/[\s*]+/).filter(Boolean);
    if (!words.length || words.some((w) => /[^\x21-\x7e]/.test(w))) return [];
    // 가장 긴 낱말로 훑고 나머지는 찾은 이름에서만 본다
    const longest = words.reduce((a, b) => (b.length > a.length ? b : a));
    const needle = asciiBytes(longest);
    const rest = words.filter((w) => w !== longest);
    const exact: number[] = [];
    const inName: number[] = [];
    const inPath: number[] = [];
    const [from, to] = this.range(folder);
    for (let i = from, at = this.starts[from]!; i < to; ) {
      at = indexOfBytes(this.names, needle, at, this.starts[to]!);
      if (at < 0) break;
      while (this.starts[i + 1]! <= at) i++;
      // 옆 파일 이름과 이어져 우연히 맞은 것은 지나간다
      if (at + needle.length > this.starts[i + 1]!) {
        at++;
        continue;
      }
      const path = this.path(i);
      const inFolder = path.slice(folder.length);
      if ([longest, ...rest].every((w) => inFolder.includes(w))) {
        const name = path.slice(path.lastIndexOf('/') + 1);
        if (words.length === 1 && (name === words[0] || name.replace(/\.[^.]*$/, '') === words[0])) exact.push(i);
        else if (words.every((w) => name.includes(w))) inName.push(i);
        else inPath.push(i);
      }
      at = this.starts[++i]!;
    }
    return exact.concat(inName, inPath);
  }

  /** 캐시 파일로 */
  serialize(): Uint8Array {
    const header = asciiBytes(JSON.stringify({ ...this.meta, count: this.length, namesSize: this.names.length }));
    const head = new Uint8Array(pad4(12 + header.length));
    new Uint32Array(head.buffer, 0, 3).set([MAGIC, FORMAT, header.length]);
    head.set(header, 12);
    const parts = [this.starts, this.size, this.offset, this.packed, this.archive, this.keys, this.names];
    return concat([head, ...parts.map((a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength))]);
  }

  /** 다른 버전·깨진 캐시면 undefined */
  static deserialize(data: Uint8Array, version: GameVersion): FileList | undefined {
    if (data.length < 12 || u32le(data, 0) !== MAGIC || u32le(data, 4) !== FORMAT) return undefined;
    const headerEnd = 12 + u32le(data, 8);
    if (headerEnd > data.length) return undefined;
    let header: FileListMeta & { count: number; namesSize: number };
    try {
      header = JSON.parse(ascii(data, 12, headerEnd));
    } catch {
      return undefined;
    }
    const { count, namesSize, ...meta } = header;
    if (meta.name !== version.name || meta.buildConfig !== version.buildConfig || meta.cdnConfig !== version.cdnConfig) return undefined;
    // 숫자 배열은 4바이트 자리에 맞아야 해서, 어긋나 있으면 복사한다
    const b = data.byteOffset % 4 ? data.slice() : data;
    let at = pad4(headerEnd);
    if (b.length !== at + (count + 1) * 4 + count * (4 * 3 + 2 + 16) + namesSize) return undefined;
    const take = (bytes: number) => {
      const start = b.byteOffset + at;
      at += bytes;
      return start;
    };
    const u32 = (n: number) => new Uint32Array(b.buffer, take(n * 4), n);
    const starts = u32(count + 1);
    const size = u32(count);
    const offset = u32(count);
    const packed = u32(count);
    const archive = new Uint16Array(b.buffer, take(count * 2), count);
    const keys = new Uint8Array(b.buffer, take(count * 16), count * 16);
    return new FileList(meta, new Uint8Array(b.buffer, take(namesSize), namesSize), starts, size, archive, offset, packed, keys);
  }

  /** prefix 보다 앞에 오지 않는 첫 번호 */
  private lowerBound(prefix: Uint8Array): number {
    let lo = 0;
    let hi = this.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (compareBytes(this.names, this.starts[mid]!, this.starts[mid + 1]!, prefix, 0, prefix.length) < 0) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
}

const pad4 = (n: number) => (n + 3) & ~3;

function compareBytes(a: Uint8Array, aFrom: number, aTo: number, b: Uint8Array, bFrom: number, bTo: number): number {
  const n = Math.min(aTo - aFrom, bTo - bFrom);
  for (let i = 0; i < n; i++) {
    const d = a[aFrom + i]! - b[bFrom + i]!;
    if (d) return d;
  }
  return aTo - aFrom - (bTo - bFrom);
}

function indexOfBytes(b: Uint8Array, needle: Uint8Array, from: number, end: number): number {
  const first = needle[0]!;
  const n = needle.length;
  for (let i = from; i <= end - n; i++) {
    if (b[i] !== first) continue;
    let k = 1;
    while (k < n && b[i + k] === needle[k]) k++;
    if (k === n) return i;
  }
  return -1;
}

/** 나무를 훑으며 모으고, 끝나면 경로 순으로 정리한 FileList 를 만든다 */
export class FileListBuilder {
  private names = new Uint8Array(1 << 20);
  private used = 0;
  private count = 0;
  private starts = new Uint32Array(1 << 16);
  private entries = new Int32Array(1 << 16);
  private sizes = new Uint32Array(1 << 16);

  /** entry = ArchiveTable 의 항목 번호 (없으면 -1) */
  add(path: Uint8Array, entry: number, size: number): void {
    if (this.used + path.length > this.names.length) this.names = grow(this.names, new Uint8Array(this.names.length * 2));
    if (this.count + 1 >= this.starts.length) {
      const length = this.starts.length * 2;
      this.starts = grow(this.starts, new Uint32Array(length));
      this.entries = grow(this.entries, new Int32Array(length));
      this.sizes = grow(this.sizes, new Uint32Array(length));
    }
    this.names.set(path, this.used);
    this.entries[this.count] = entry;
    this.sizes[this.count] = size;
    this.used += path.length;
    this.starts[++this.count] = this.used;
  }

  build(meta: FileListMeta, table: { keys: Uint8Array; archive: Uint16Array; offset: Uint32Array; size: Uint32Array }): FileList {
    const { count, names, starts } = this;
    const order = Uint32Array.from({ length: count }, (_, i) => i).sort((a, b) => compareBytes(names, starts[a]!, starts[a + 1]!, names, starts[b]!, starts[b + 1]!));
    const out = {
      names: new Uint8Array(this.used),
      starts: new Uint32Array(count + 1),
      size: new Uint32Array(count),
      archive: new Uint16Array(count),
      offset: new Uint32Array(count),
      packed: new Uint32Array(count),
      keys: new Uint8Array(count * 16),
    };
    let at = 0;
    order.forEach((from, i) => {
      out.names.set(names.subarray(starts[from]!, starts[from + 1]!), at);
      out.starts[i + 1] = at += starts[from + 1]! - starts[from]!;
      out.size[i] = this.sizes[from]!;
      const entry = this.entries[from]!;
      if (entry < 0) {
        out.archive[i] = MISSING;
        return;
      }
      out.archive[i] = table.archive[entry]!;
      out.offset[i] = table.offset[entry]!;
      out.packed[i] = table.size[entry]!;
      out.keys.set(table.keys.subarray(entry * 16, entry * 16 + 16), i * 16);
    });
    return new FileList(meta, out.names, out.starts, out.size, out.archive, out.offset, out.packed, out.keys);
  }
}

function grow<T extends { set(from: T): void }>(from: T, to: T): T {
  to.set(from);
  return to;
}
