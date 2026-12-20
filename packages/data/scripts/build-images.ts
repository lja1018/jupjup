/**
 * raw/<patch>/hd 의 그림 → images/<id>.png (색표 PNG: 앱이 색표만 바꿔 유니크·접사 색을 입힌다). game/<patch>/item-images.json 에 있는 것만 (build:data 를 먼저 실행).
 *
 *   pnpm --filter @jupjup/data build:images -- 3.4.95032
 *   node scripts/build-images.ts --raw <dir> 3.4.95032
 */
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import type { ItemImagesRecord } from '../src/schema.ts';
import { imageId } from '../src/transform/item-images.ts';
import { listSprites, readSprite } from './sprites.ts';

/** 화면에서 가장 크게 그리는 높이(ui-core IMAGE_SIZE.max)의 2배 — 레티나에서 선명한 만큼만 */
const MAX_HEIGHT = 192;

const pkgDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { values, positionals } = parseArgs({ allowPositionals: true, options: { raw: { type: 'string', default: join(pkgDir, 'raw') } } });
const patch = positionals[0];
if (!patch) throw new Error('사용법: node scripts/build-images.ts [--raw <dir>] <patch>');

const outDir = join(pkgDir, 'images');
const { images } = JSON.parse(await readFile(join(pkgDir, 'game', patch, 'item-images.json'), 'utf8')) as ItemImagesRecord;
const sprites = new Map([...(await listSprites(join(resolve(values.raw), patch, 'hd')))].map(([name, path]) => [imageId(name), path]));

await mkdir(outDir, { recursive: true });
for (const f of await readdir(outDir)) if (f.endsWith('.png')) await rm(join(outDir, f));
let total = 0;
const convert = async (id: string) => {
  const path = sprites.get(id);
  if (!path) throw new Error(`그림 없음: ${id}`);
  const { width, height, rgba } = await readSprite(path);
  const file = await sharp(rgba, { raw: { width, height, channels: 4 } })
    .resize({ height: Math.min(height, MAX_HEIGHT) })
    .png({ palette: true, quality: 90, effort: 10 })
    .toBuffer();
  await writeFile(join(outDir, `${id}.png`), file);
  total += file.length;
};
await Promise.all(Object.keys(images).map(convert));
console.log(`✓ 그림 ${Object.keys(images).length}개, ${(total / 1024 / 1024).toFixed(2)}MB → ${outDir}`);
