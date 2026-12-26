/**
 * raw/<patch>/{excel,strings,hd,layouts} → game/<patch>/*.json (그림 파일은 build-images.ts)
 *
 *   pnpm --filter @jupjup/data build:data              # raw/ 아래 모든 패치
 *   pnpm --filter @jupjup/data build:data -- 2.6       # 특정 패치만
 *   node scripts/build.ts --raw <dir> --out <dir> 2.6  # 경로 지정 (테스트 fixture 등)
 */
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  buildDataset,
  EXCEL_FILES,
  MissingSourceError,
  OPTIONAL_EXCEL_FILES,
  type RawInput,
} from '../src/build-dataset.ts';
import { DATASET_FILES, type Dataset } from '../src/schema.ts';
import { DROP_STRING_FILES, STRING_FILES } from '../src/strings.ts';
import { readItemImages } from './sprites.ts';

const pkgDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    raw: { type: 'string', default: join(pkgDir, 'raw') },
    out: { type: 'string', default: join(pkgDir, 'game') },
  },
});
const rawRoot = resolve(values.raw);
const outRoot = resolve(values.out);

async function listDirs(dir: string): Promise<string[]> {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    return entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
  } catch {
    return [];
  }
}

/** 디렉터리의 파일을 소문자 basename(확장자 제외) → 경로 로 (D2R CASC 경로는 대소문자가 섞임) */
async function indexFiles(dir: string, ext: string): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  try {
    for (const name of await readdir(dir)) {
      if (name.toLowerCase().endsWith(ext)) {
        map.set(name.slice(0, -ext.length).toLowerCase(), join(dir, name));
      }
    }
  } catch {
    // 디렉터리 없음 → 빈 맵 (buildDataset 이 누락 파일을 보고)
  }
  return map;
}

async function readRaw(patch: string): Promise<RawInput> {
  const excelFiles = await indexFiles(join(rawRoot, patch, 'excel'), '.txt');
  const stringFiles = await indexFiles(join(rawRoot, patch, 'strings'), '.json');
  const input: RawInput = { patch, excel: {}, strings: {} };
  for (const f of [...EXCEL_FILES, ...OPTIONAL_EXCEL_FILES]) {
    const p = excelFiles.get(f);
    if (p) input.excel[f] = await readFile(p, 'utf8');
  }
  for (const f of [...STRING_FILES, ...DROP_STRING_FILES]) {
    const p = stringFiles.get(f);
    if (p) input.strings[f] = await readFile(p, 'utf8');
  }
  const images = await readItemImages(join(rawRoot, patch));
  if (images) input.images = images;
  return input;
}

async function writeDataset(patch: string, dataset: Dataset): Promise<string> {
  const dir = join(outRoot, patch);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  for (const [key, file] of Object.entries(DATASET_FILES)) {
    const value = dataset[key as keyof Dataset];
    await writeFile(join(dir, file), `${JSON.stringify(value, null, 2)}\n`);
  }
  return dir;
}

async function main(): Promise<number> {
  const patches = positionals.length > 0 ? positionals : await listDirs(rawRoot);
  if (patches.length === 0) {
    console.error(
      `원본 데이터가 없습니다: ${rawRoot}/<patch>/{excel,strings}\n` +
        `CascView 로 추출하는 방법은 packages/data/raw/README.md 참고.`,
    );
    return 1;
  }

  let failed = 0;
  for (const patch of patches) {
    try {
      const dataset = buildDataset(await readRaw(patch));
      const dir = await writeDataset(patch, dataset);
      const { counts, warnings } = dataset.meta;
      console.log(`✓ ${patch} → ${dir}`);
      console.log(`  ${Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(' ')}`);
      if (warnings.length > 0) {
        console.log(`  경고 ${warnings.length}건 (전체는 meta.json):`);
        for (const w of warnings.slice(0, 20)) console.log(`   - ${w}`);
        if (warnings.length > 20) console.log(`   … 외 ${warnings.length - 20}건`);
      }
    } catch (e) {
      failed++;
      if (e instanceof MissingSourceError) {
        console.error(`✗ ${patch}: ${e.message}\n  (${join(rawRoot, patch)} 확인)`);
      } else {
        console.error(`✗ ${patch}:`, e);
      }
    }
  }
  return failed > 0 ? 1 : 0;
}

process.exitCode = await main();
