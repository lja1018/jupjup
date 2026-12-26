// 테스트 전용: 손으로 만든 작은 게임 (블리자드 서버와 같은 형식). 원본 게임 파일은 저장소에 넣지 않는다
import { asciiBytes, concat, hex } from './bytes';
import { CDN_HOSTS, VERSIONS_URL } from './game-files';
import type { CascHost, FileWriter } from './host';
import { md5 } from './md5';

const u32 = (n: number) => Uint8Array.of(n >>> 24, n >>> 16, n >>> 8, n);
const u32le = (n: number) => u32(n).reverse();
const cat = (...parts: (Uint8Array | string | number[])[]) => concat(parts.map((p) => (typeof p === 'string' ? asciiBytes(p) : p instanceof Uint8Array ? p : Uint8Array.from(p))));

/** 진짜 zlib 대신 뒤집기 — 압축 풀기는 주입하는 것이라 불렸는지만 보면 된다 */
const flip = (b: Uint8Array) => b.slice().reverse();

export interface Packed {
  key: Uint8Array;
  data: Uint8Array;
}

export function blte(chunks: { mode: string; data: Uint8Array }[]): Packed {
  const bodies = chunks.map((c) => cat(c.mode, c.mode === 'Z' ? flip(c.data) : c.data));
  const n = chunks.length;
  const header = cat('BLTE', u32(12 + n * 24), [0x0f, 0, 0, n], ...bodies.flatMap((b, i) => [u32(b.length), u32(chunks[i]!.data.length), md5(b)]));
  return { key: md5(header), data: cat(header, ...bodies) };
}

/** 조각표 없는 파일 */
export function plainBlte(data: Uint8Array): Packed {
  const whole = cat('BLTE', u32(0), 'N', data);
  return { key: md5(whole), data: whole };
}

/** 묶음 index. offsets 가 없으면 file-index */
export function archiveIndex(files: readonly Packed[], offsets?: number[]): { name: string; data: Uint8Array } {
  const entries = files.map((f, i) => cat(f.key, u32(f.data.length), offsets ? u32(offsets[i]!) : []));
  const entrySize = offsets ? 24 : 20;
  const perBlock = Math.floor(4096 / entrySize);
  const blocks: Uint8Array[] = [];
  for (let i = 0; i < entries.length; i += perBlock) {
    const block = new Uint8Array(4096);
    block.set(concat(entries.slice(i, i + perBlock)));
    blocks.push(block);
  }
  const toc = cat(...blocks.map((_, i) => files[Math.min(files.length, (i + 1) * perBlock) - 1]!.key), ...blocks.map((b) => md5(b).slice(0, 8)));
  const footer = cat(md5(toc).slice(0, 8), [1, 0, 0, 4, offsets ? 4 : 0, 4, 16, 8], u32le(files.length), new Uint8Array(8));
  return { name: hex(md5(footer)), data: cat(...blocks, toc, footer) };
}

type Tree = { [name: string]: Tree | { key: Uint8Array; size: number } };
const isFile = (x: Tree | { key: Uint8Array; size: number }): x is { key: Uint8Array; size: number } => x.key instanceof Uint8Array;

/** 이름 나무. 폴더는 '이름 + 뒤 구분자 + 하위 묶음' 으로 쓴다 */
export function tvfs(tree: Tree): Uint8Array {
  const keys: Uint8Array[] = [];
  const spans: Uint8Array[] = [];
  const count = (t: Tree): number => Object.values(t).reduce<number>((n, x) => n + (isFile(x) ? 1 : count(x)), 0);
  /** 키 위치의 길이는 키 표의 크기에 따라 달라진다 */
  const wide = count(tree) * 9 > 0xff;
  const node = (t: Tree): Uint8Array =>
    cat(
      ...Object.entries(t).map(([name, x]) => {
        if (!isFile(x)) {
          const inner = node(x);
          return cat([name.length], name, [0, 0xff], u32(0x80000000 + inner.length + 4), inner);
        }
        const at = spans.length * (wide ? 11 : 10);
        spans.push(cat([1], u32(0), u32(x.size), u32(keys.length * 9).slice(wide ? 2 : 3)));
        keys.push(x.key.slice(0, 9));
        return cat([name.length], name, [0xff], u32(at));
      }),
    );
  const body = node(tree);
  const path = cat([0xff], u32(0x80000000 + body.length + 4), body);
  const vfs = concat(spans);
  const cft = concat(keys);
  const start = 46;
  const head = cat('TVFS', [1, start, 9, 9], u32(0), u32(start), u32(path.length), u32(start + path.length), u32(vfs.length), u32(start + path.length + vfs.length), u32(cft.length));
  return cat(head, new Uint8Array(start - head.length), path, vfs, cft);
}

export const text = (s: string) => asciiBytes(s);
export const VERSION = '9.9.12345';

export interface FakeGame {
  host: CascHost;
  /** 받은 주소 (범위가 있으면 끝에 붙임) */
  requests: string[];
  /** 서버의 파일: 경로 → 내용 (망가뜨려 볼 수 있게) */
  server: Map<string, Uint8Array>;
  cache: { data?: Uint8Array };
}

/** files: `data:` 아래 경로 → 내용. loose = 묶음이 아니라 파일 하나로 올리는 경로, lost = 이름만 있고 위치가 없는 경로 */
export function fakeGame(files: Record<string, Packed & { size: number }>, loose: string[] = [], lost: string[] = []): FakeGame {
  const tree: Tree = {};
  for (const [path, f] of Object.entries(files)) {
    const parts = path.split('/');
    const name = parts.pop()!;
    let at = tree;
    for (const p of parts) at = (at[p] ??= {}) as Tree;
    at[name] = { key: f.key, size: f.size };
  }
  const innerTree = tvfs(tree);
  const inner = blte([{ mode: 'Z', data: innerTree }]);
  const root = blte([{ mode: 'N', data: tvfs({ data: { key: inner.key, size: innerTree.length } }) }]);

  const server = new Map<string, Uint8Array>();
  const put = (kind: string, name: string, data: Uint8Array) => server.set(`tpr/osi/${kind}/${name.slice(0, 2)}/${name.slice(2, 4)}/${name}`, data);
  const packed = [...Object.entries(files).filter(([p]) => !loose.includes(p) && !lost.includes(p)).map(([, f]) => f), inner];
  const offsets: number[] = [];
  packed.reduce((at, f) => (offsets.push(at), at + f.data.length), 0);
  const archive = archiveIndex(packed, offsets);
  put('data', archive.name, concat(packed.map((f) => f.data)));
  put('data', `${archive.name}.index`, archive.data);
  const singles = [...loose.map((p) => files[p]!), root];
  for (const f of singles) put('data', hex(f.key), f.data);
  const fileIndex = archiveIndex(singles);
  put('data', `${fileIndex.name}.index`, fileIndex.data);
  const config = (s: string) => {
    const data = text(s);
    const name = hex(md5(data));
    put('config', name, data);
    return name;
  };
  const zero = '0'.repeat(32);
  const build = config(`# Build Configuration\n\nvfs-root = ${zero} ${hex(root.key)}\nvfs-1 = ${zero} ${hex(root.key)}\nvfs-2 = ${zero} ${hex(inner.key)}\n`);
  const cdn = config(`# CDN Configuration\n\narchives = ${archive.name}\nfile-index = ${fileIndex.name}\n`);
  const versions = text(`Region!STRING:0|BuildConfig!HEX:16|CDNConfig!HEX:16|KeyRing!HEX:16|BuildId!DEC:4|VersionsName!String:0\n## seqn = 1\nus|${build}|${cdn}||12345|${VERSION}\n`);

  const requests: string[] = [];
  const cache: FakeGame['cache'] = {};
  return {
    requests,
    server,
    cache,
    host: {
      async fetch(url, range) {
        requests.push(range ? `${url} ${range[0]}-${range[1]}` : url);
        if (url === VERSIONS_URL) return versions;
        const cdnHost = CDN_HOSTS.find((h) => url.startsWith(`${h}/`));
        const data = cdnHost && server.get(url.slice(cdnHost.length + 1));
        if (!data) throw new Error(`HTTP 404 ${url}`);
        return range ? data.slice(...range) : data.slice();
      },
      inflate: flip,
      readCache: async () => cache.data,
      writeCache: async (data) => void (cache.data = data),
    },
  };
}

/** 메모리에 쓰는 저장소. finish() 한 것만 files 에 들어간다 */
export function memoryWriter(): { writer: FileWriter; files: Map<string, Uint8Array>; discarded: string[] } {
  const files = new Map<string, Uint8Array>();
  const discarded: string[] = [];
  return {
    files,
    discarded,
    writer: {
      async create(path) {
        const parts: Uint8Array[] = [];
        return {
          write: async (d) => void parts.push(d.slice()),
          finish: async () => void files.set(path, concat(parts)),
          discard: async () => void discarded.push(path),
        };
      },
    },
  };
}
