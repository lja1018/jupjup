import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { ReleaseAsset } from '@jupjup/core';

/** .rayext = zip. macOS·Windows 기본 tar(bsdtar)가 zip 을 푼다. Windows 는 PATH 앞의 다른 tar(Git 등)를 피해 시스템 것을 쓴다 */
const TAR = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : '/usr/bin/tar';

async function download(asset: ReleaseAsset, onProgress?: (ratio: number) => void): Promise<Buffer> {
  const res = await fetch(asset.url);
  if (!res.ok || !res.body) throw new Error(`내려받기 실패 (HTTP ${res.status})`);
  const total = Number(res.headers.get('content-length'));
  const chunks: Uint8Array[] = [];
  let received = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    chunks.push(chunk);
    received += chunk.length;
    if (total > 0) onProgress?.(Math.min(1, received / total));
  }
  return Buffer.concat(chunks);
}

/** 확장 묶음(.rayext)을 받아 dir/<version> 에 풀고 그 폴더를 돌려준다. dir 에 있던 이전 것은 지운다 */
export async function downloadExtension(
  asset: ReleaseAsset,
  { dir, version, extensionName, onProgress }: { dir: string; version: string; extensionName: string; onProgress?: (ratio: number) => void },
): Promise<string> {
  const data = await download(asset, onProgress);
  if (asset.sha256 && createHash('sha256').update(data).digest('hex') !== asset.sha256) throw new Error('받은 파일이 릴리스의 파일과 다릅니다');
  const folder = join(dir, version);
  await rm(dir, { recursive: true, force: true });
  await mkdir(folder, { recursive: true });
  const archive = join(dir, 'update.zip');
  await writeFile(archive, data);
  await promisify(execFile)(TAR, ['-xf', archive, '-C', folder]);
  await rm(archive);
  const manifest = JSON.parse(await readFile(join(folder, 'package.json'), 'utf8')) as { name?: string };
  if (manifest.name !== extensionName) throw new Error('줍줍 확장이 아닌 파일입니다');
  return folder;
}
