import type { FileList } from './file-list';
import type { GameFiles } from './game-files';
import type { FileWriter } from './host';
import { pool } from './pool';

/** 꺼낼 파일 하나 */
export interface ExtractItem {
  file: number;
  /** 저장 폴더 아래의 경로 */
  to: string;
}

export interface ExtractProgress {
  done: number;
  total: number;
  /** 크기 기준 0~1 */
  ratio: number;
}

export interface ExtractResult {
  done: number;
  failed: { path: string; reason: string }[];
  cancelled: boolean;
}

const SMALL = 1024 * 1024;
const SMALL_REQUESTS = 24;
/** 큰 파일은 메모리를 아끼려고 조금씩만 함께 받는다 */
const LARGE_REQUESTS = 4;

/** 저장해도 되는 상대 경로인지. 서버에서 온 이름이 저장 폴더 밖을 가리키거나 Windows 가 못 쓰는 이름이면 던진다 */
export function safePath(path: string): string {
  const ok = path.split('/').every((part) => part && !/[<>:"|?*\\\x00-\x1f]|[. ]$/.test(part) && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part));
  if (!ok) throw new Error(`저장할 수 없는 파일 이름입니다: ${path}`);
  return path;
}

/** 고른 파일들을 게임 안의 폴더 구조 그대로: `<버전>/data/global/excel/weapons.txt` */
export function extractItems(list: FileList, files: readonly number[]): ExtractItem[] {
  return files.map((file) => ({ file, to: `${list.meta.name}/${list.path(file)}` }));
}

/**
 * 줍줍 게임 데이터를 만드는 데 필요한 파일 (packages/data/raw/README.md 의 구조: `raw/<버전>/…`).
 * 게임의 폴더 구조가 바뀌어 하나도 없는 종류가 있으면 던진다 — 빠진 채로 데이터를 만들지 않게
 */
const DATA_SETS: { from: string; to: string; pattern: RegExp }[] = [
  { from: 'data/global/excel/', to: 'excel/', pattern: /^[^/]+\.txt$/ },
  { from: 'data/local/lng/strings/', to: 'strings/', pattern: /^[^/]+\.json$/ },
  { from: 'data/hd/items/', to: 'hd/items/', pattern: /^items\.json$/ },
  { from: 'data/hd/items/', to: 'hd/items/', pattern: /^uniques\.json$/ },
  { from: 'data/hd/items/', to: 'hd/items/', pattern: /^sets\.json$/ },
  { from: 'data/hd/global/ui/items/', to: 'hd/ui/items/', pattern: /^weapon\/.+\.sprite$/ },
  { from: 'data/hd/global/ui/items/', to: 'hd/ui/items/', pattern: /^armor\/.+\.sprite$/ },
  { from: 'data/hd/global/ui/items/', to: 'hd/ui/items/', pattern: /^misc\/.+\.sprite$/ },
  { from: 'data/global/ui/layouts/', to: 'layouts/', pattern: /^globaldatahd\.json$/ },
];

export function jupjupDataItems(list: FileList): ExtractItem[] {
  return DATA_SETS.flatMap(({ from, to, pattern }) => {
    const items: ExtractItem[] = [];
    const [start, end] = list.range(from);
    for (let file = start; file < end; file++) {
      const rest = list.path(file).slice(from.length);
      if (pattern.test(rest)) items.push({ file, to: `raw/${list.meta.name}/${to}${rest}` });
    }
    if (!items.length) throw new Error(`게임 파일의 구조가 달라졌습니다: ${from} 에서 ${pattern.source} 를 찾지 못했습니다`);
    return items;
  });
}

/** 받아서 저장. 파일 하나가 실패해도 나머지는 계속하고 실패한 것을 알려 준다 */
export async function extractFiles(
  game: GameFiles,
  items: readonly ExtractItem[],
  writer: FileWriter,
  { onProgress, isCancelled = () => false }: { onProgress?: (p: ExtractProgress) => void; isCancelled?: () => boolean } = {},
): Promise<ExtractResult> {
  const { list } = game;
  const totalSize = Math.max(1, list.totalSize(items.map((x) => x.file)));
  const failed: ExtractResult['failed'] = [];
  let done = 0;
  let handled = 0;
  const report = () => onProgress?.({ done, total: items.length, ratio: Math.min(1, handled / totalSize) });

  const one = async ({ file, to }: ExtractItem) => {
    let written = 0;
    try {
      const out = await writer.create(safePath(to));
      try {
        for await (const part of game.stream(file)) {
          if (isCancelled()) return await out.discard();
          await out.write(part);
          written += part.length;
          handled += part.length;
          report();
        }
        await out.finish();
        done++;
      } catch (e) {
        await out.discard().catch(() => {});
        throw e;
      }
    } catch (e) {
      handled += list.size[file]! - written;
      failed.push({ path: to, reason: e instanceof Error ? e.message : String(e) });
    }
    report();
  };
  await pool(items.filter((x) => list.size[x.file]! <= SMALL), SMALL_REQUESTS, one, isCancelled);
  await pool(items.filter((x) => list.size[x.file]! > SMALL), LARGE_REQUESTS, one, isCancelled);
  return { done, failed, cancelled: done + failed.length < items.length };
}
