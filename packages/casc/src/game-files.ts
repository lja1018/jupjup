import { addIndex, ArchiveTable, LOOSE, MISSING, readIndexLayout, SHORT_KEY, verifyIndex } from './archive-index';
import { BLTE_PREFIX, blteHeaderSize, decodeChunk, parseBlte, type BlteChunk } from './blte';
import { asciiBytes, ascii, concat, fromHex, hex, sameBytes } from './bytes';
import { configKeys, parseConfig, parseVersions, type GameVersion } from './config';
import { FileList, FileListBuilder, gamePath } from './file-list';
import type { CascHost } from './host';
import { md5 } from './md5';
import { pool } from './pool';
import { readTvfs } from './tvfs';

/** 버전 정보의 키(MD5)부터 모든 데이터가 이어서 확인되므로, 처음인 여기는 반드시 https 로 받는다 */
export const VERSIONS_URL = 'https://us.version.battle.net/v2/products/osi/versions';
export const CDN_HOSTS = ['https://level3.ssl.blizzard.com', 'https://us.cdn.blizzard.com'] as const;
const CDN_PATH = 'tpr/osi';
const ATTEMPTS = 4;
const INDEX_REQUESTS = 16;
/** 큰 파일은 이만큼씩 나눠 받아 바로 쓴다 (영상 하나가 500MB) */
const PIECE = 4 * 1024 * 1024;
/** 나눠 받을 때 조각표를 읽으려고 처음에 받는 만큼 */
const HEAD = 64 * 1024;

export interface OpenProgress {
  /** 0~1 */
  ratio: number;
}

interface Stored {
  archive: number;
  offset: number;
  packed: number;
  key: Uint8Array;
}

/** 블리자드 배포 서버의 한 게임 버전 */
export class GameFiles {
  constructor(
    private readonly host: CascHost,
    readonly list: FileList,
  ) {}

  get version(): string {
    return this.list.meta.name;
  }

  /** 압축을 푼 내용을 앞에서부터 조각으로 */
  async *stream(i: number): AsyncGenerator<Uint8Array> {
    const { list } = this;
    if (list.archive[i] === MISSING) throw new Error('배포 서버의 목록에 이 파일의 위치가 없습니다');
    const stored = { archive: list.archive[i]!, offset: list.offset[i]!, packed: list.packed[i]!, key: list.key(i) };
    let left = list.size[i]!;
    for await (const part of readStored(this.host, list.meta.archives, stored, left)) {
      left -= part.length;
      yield part;
    }
    if (left !== 0) throw new Error('받은 파일의 크기가 다릅니다');
  }

  async read(i: number): Promise<Uint8Array> {
    const parts: Uint8Array[] = [];
    for await (const part of this.stream(i)) parts.push(part);
    return concat(parts);
  }

  /** 앞에서부터 적어도 limit 바이트 (미리보기용. 파일이 더 짧으면 전부) */
  async readStart(i: number, limit: number): Promise<Uint8Array> {
    const parts: Uint8Array[] = [];
    let size = 0;
    for await (const part of this.stream(i)) {
      parts.push(part);
      if ((size += part.length) >= limit) break;
    }
    return concat(parts);
  }
}

/** 지금 버전의 파일 목록 열기. 버전이 그대로면 캐시를 쓴다 (refresh = 캐시를 쓰지 않고 다시 받기) */
export async function openGameFiles(host: CascHost, { onProgress, refresh = false }: { onProgress?: (p: OpenProgress) => void; refresh?: boolean } = {}): Promise<GameFiles> {
  const version = parseVersions(await retry(() => host.fetch(VERSIONS_URL)));
  if (!refresh) {
    // 캐시는 없어도 되는 것이라 읽지 못하면 새로 받는다
    const cached = await host.readCache().catch(() => undefined);
    const list = cached && FileList.deserialize(cached, version);
    if (list) return new GameFiles(host, list);
  }
  const list = await loadList(host, version, (ratio) => onProgress?.({ ratio }));
  await host.writeCache(list.serialize()).catch(() => {});
  return new GameFiles(host, list);
}

async function loadList(host: CascHost, version: GameVersion, onProgress: (ratio: number) => void): Promise<FileList> {
  const config = async (key: string) => {
    const data = await cdn(host, 'config', key);
    if (hex(md5(data)) !== key) throw new Error('받은 게임 설정이 깨졌습니다');
    return parseConfig(data);
  };
  const [build, cdnConfig] = await Promise.all([config(version.buildConfig), config(version.cdnConfig)]);
  const archives = configKeys(cdnConfig, 'archives');
  if (archives.length >= MISSING) throw new Error('게임 데이터 묶음이 너무 많습니다');

  const names = [...archives, ...configKeys(cdnConfig, 'file-index')];
  const indexes: Uint8Array[] = [];
  let received = 0;
  // 받는 양으로 보면 목록 나무가 절반이라 여기까지를 절반으로 친다
  await pool(names, INDEX_REQUESTS, async (name, i) => {
    const data = await cdn(host, 'data', `${name}.index`);
    verifyIndex(data, name);
    indexes[i] = data;
    onProgress((++received / names.length) * 0.5);
  });
  const table = new ArchiveTable(indexes.reduce((n, b) => n + readIndexLayout(b).count, 0));
  indexes.forEach((b, i) => addIndex(table, b, i < archives.length ? i : LOOSE));

  // 목록 나무(vfs-root)와 그 안에 이어진 다른 나무들. 전체 키는 설정에 있다
  const trees = new Map<string, Uint8Array>();
  for (const [name, keys] of build) if (/^vfs-(root|\d+)$/.test(name) && keys[1]) trees.set(keys[1].slice(0, SHORT_KEY * 2), fromHex(keys[1]));
  const root = build.get('vfs-root')?.[1];
  if (!root) throw new Error('게임 설정에 vfs-root 이 없습니다');

  const builder = new FileListBuilder();
  const read = new Set<string>();
  const readTree = async (key: Uint8Array, prefix: string): Promise<void> => {
    const entry = table.find(key, 0);
    const stored = entry < 0 ? { archive: LOOSE, offset: 0, packed: 0, key } : { archive: table.archive[entry]!, offset: table.offset[entry]!, packed: table.size[entry]!, key };
    const parts: Uint8Array[] = [];
    for await (const part of readStored(host, archives, stored)) parts.push(part);
    const inner: [Uint8Array, string][] = [];
    readTvfs(concat(parts), (name, file) => {
      const short = hex(file.source, file.keyAt, file.keyAt + SHORT_KEY);
      const tree = trees.get(short);
      if (tree) {
        if (!read.has(short)) inner.push([tree, `${prefix}${ascii(name)}:`]);
        read.add(short);
        return;
      }
      builder.add(asciiBytes(gamePath(prefix + ascii(name))), table.find(file.source, file.keyAt), file.size);
    });
    for (const [k, p] of inner) await readTree(k, p);
  };
  onProgress(0.6);
  await readTree(fromHex(root), '');
  onProgress(0.95);
  return builder.build({ ...version, archives }, table);
}

/** size = 풀었을 때 크기 (조각표가 없는 파일에만 필요) */
async function* readStored(host: CascHost, archives: readonly string[], file: Stored, size?: number): AsyncGenerator<Uint8Array> {
  const loose = file.archive === LOOSE;
  const name = loose ? hex(file.key) : archives[file.archive]!;
  const fetchRange = (from: number, to: number) => cdn(host, 'data', name, [file.offset + from, file.offset + to]);
  const known = file.packed > 0;

  // 작은 파일은 한 번에 받는다 (크기를 모르는 것은 목록 나무뿐)
  let head = known ? await fetchRange(0, Math.min(file.packed, file.packed <= PIECE ? file.packed : HEAD)) : await cdn(host, 'data', name);
  const total = known ? file.packed : head.length;
  const headerSize = blteHeaderSize(head);
  if (headerSize > head.length) {
    if (headerSize > total) throw new Error('받은 데이터가 깨졌습니다 (조각표)');
    head = concat([head, await fetchRange(head.length, headerSize)]);
  }
  if (!headerSize) {
    // 조각표가 없으면 키가 전체의 MD5
    const whole = head.length === total ? head : concat([head, await fetchRange(head.length, total)]);
    if (!sameBytes(md5(whole), file.key)) throw new Error('받은 데이터가 깨졌습니다');
    const [chunk] = parseBlte(whole.subarray(0, BLTE_PREFIX), file.key, total);
    if (size === undefined) throw new Error('게임 파일 목록의 크기를 알 수 없습니다');
    yield await decodeChunk(host, whole.subarray(chunk!.start), chunk!, size);
    return;
  }

  const chunks = parseBlte(head.subarray(0, headerSize), file.key, total);
  if (chunks.reduce((n, c) => n + c.size, headerSize) !== total) throw new Error('받은 데이터가 깨졌습니다 (크기)');
  if (head.length === total) {
    for (const c of chunks) yield await decodeChunk(host, head.subarray(c.start, c.start + c.size), c, c.decoded!);
    return;
  }
  for (const group of groupChunks(chunks)) {
    const start = group[0]!.start;
    const last = group[group.length - 1]!;
    const data = await fetchRange(start, last.start + last.size);
    for (const c of group) yield await decodeChunk(host, data.subarray(c.start - start, c.start - start + c.size), c, c.decoded!);
  }
}

/** 이어진 조각들을 PIECE 이하로 묶는다 (한 조각이 더 크면 그것만) */
function groupChunks(chunks: BlteChunk[]): BlteChunk[][] {
  const groups: BlteChunk[][] = [];
  let size = 0;
  for (const c of chunks) {
    if (!groups.length || size + c.size > PIECE) {
      groups.push([]);
      size = 0;
    }
    groups[groups.length - 1]!.push(c);
    size += c.size;
  }
  return groups;
}

function cdn(host: CascHost, kind: 'config' | 'data', name: string, range?: readonly [number, number]): Promise<Uint8Array> {
  const path = `${CDN_PATH}/${kind}/${name.slice(0, 2)}/${name.slice(2, 4)}/${name}`;
  return retry(async (attempt) => {
    const data = await host.fetch(`${CDN_HOSTS[attempt % CDN_HOSTS.length]}/${path}`, range);
    if (range && data.length !== range[1] - range[0]) throw new Error('받은 데이터의 크기가 다릅니다');
    return data;
  });
}

async function retry<T>(run: (attempt: number) => Promise<T>): Promise<T> {
  let error: unknown;
  for (let i = 0; i < ATTEMPTS; i++) {
    try {
      return await run(i);
    } catch (e) {
      error = e;
    }
  }
  throw error;
}
