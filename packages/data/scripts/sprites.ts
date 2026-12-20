/** raw/<patch>/hd 읽기 — 연결표와 .sprite 그림 (build.ts 와 build-images.ts 공용) */
import { open, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { RawItemImages } from '../src/transform/item-images.ts';

const EXT = '.sprite';
/** SpA1 + 버전 31, 폭 u32@8, 높이 u32@12, 프레임 수 u32@20, 40바이트부터 RGBA */
const HEADER = 40;

function parseHeader(b: Buffer, path: string): { width: number; height: number } {
  if (b.toString('latin1', 0, 4) !== 'SpA1' || b.readUInt16LE(4) !== 31 || b.readUInt32LE(20) !== 1) throw new Error(`읽을 수 없는 그림 형식: ${path}`);
  return { width: b.readUInt32LE(8), height: b.readUInt32LE(12) };
}

/** 큰 그림 전부: '<weapon|armor|misc>/<asset>' → 파일 경로 (.lowend 는 절반 크기라 쓰지 않는다) */
export async function listSprites(hd: string): Promise<Map<string, string>> {
  const root = join(hd, 'ui', 'items');
  const files = await readdir(root, { recursive: true });
  return new Map(
    files
      .filter((f) => f.endsWith(EXT) && !f.endsWith(`.lowend${EXT}`))
      .sort()
      .map((f) => [f.slice(0, -EXT.length).replaceAll('\\', '/'), join(root, f)]),
  );
}

export async function readSprite(path: string): Promise<{ width: number; height: number; rgba: Buffer }> {
  const b = await readFile(path);
  const size = parseHeader(b, path);
  return { ...size, rgba: b.subarray(HEADER, HEADER + size.width * size.height * 4) };
}

/** raw/<patch> → 연결표·그림 크기·색 값. hd 나 layouts 를 추출하지 않았으면 undefined */
export async function readItemImages(raw: string): Promise<RawItemImages | undefined> {
  const hd = join(raw, 'hd');
  const list = await readdir(hd).catch(() => undefined);
  const layout = await readFile(join(raw, 'layouts', 'globaldatahd.json'), 'utf8').catch(() => undefined);
  if (!list || layout === undefined) return undefined;
  const json = (name: string) => readFile(join(hd, 'items', `${name}.json`), 'utf8');
  const sprites: RawItemImages['sprites'] = {};
  for (const [name, path] of await listSprites(hd)) {
    const file = await open(path);
    try {
      const { buffer } = await file.read(Buffer.alloc(HEADER), 0, HEADER, 0);
      sprites[name] = parseHeader(buffer, path);
    } finally {
      await file.close();
    }
  }
  return { items: await json('items'), uniques: await json('uniques'), sets: await json('sets'), sprites, layout };
}
