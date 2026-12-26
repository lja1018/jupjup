import { execFile } from 'node:child_process';
import { mkdir, open, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { inflate } from 'node:zlib';
import type { CascHost, FileWriter } from '@jupjup/casc';
import { download } from './download';
import { TAR } from './unpack';

const unzip = promisify(inflate) as (data: Uint8Array, options: { maxOutputLength: number }) => Promise<Buffer>;

/** 게임 파일 읽기의 Node 구현. cacheDir = 파일 목록(약 20MB)을 두는 폴더 */
export function nodeCascHost(cacheDir: string): CascHost {
  const cache = join(cacheDir, 'game-files.bin');
  return {
    fetch: (url, range) => download(url, { range }),
    inflate: (data, size) => unzip(data, { maxOutputLength: Math.max(1, size) }),
    readCache: () => readFile(cache).catch(() => undefined),
    async writeCache(data) {
      await mkdir(cacheDir, { recursive: true });
      await writeWhole(cache, data);
    },
  };
}

/** 쓰다가 멈춰도 반쪽짜리가 남지 않게 다른 이름으로 쓰고 바꾼다 */
async function writeWhole(path: string, data: Uint8Array) {
  const temp = `${path}.part`;
  await writeFile(temp, data);
  await rename(temp, path);
}

/** root 아래에 저장 (같은 이름의 파일은 새 것으로 바뀐다) */
export function nodeFileWriter(root: string): FileWriter {
  return {
    async create(path) {
      const target = join(root, ...path.split('/'));
      const temp = `${target}.part`;
      await mkdir(dirname(target), { recursive: true });
      const file = await open(temp, 'w');
      return {
        write: (data) => file.writeFile(data),
        async finish() {
          await file.close();
          await rename(temp, target);
        },
        async discard() {
          await file.close();
          await rm(temp, { force: true });
        },
      };
    },
  };
}

/** folder 안의 것을 zip 하나로 (폴더 이름은 넣지 않는다). COPYFILE_DISABLE = macOS 가 `._` 파일을 끼워 넣지 않게 */
export async function zipFolder(folder: string, zip: string): Promise<void> {
  const temp = `${zip}.part`;
  await mkdir(dirname(zip), { recursive: true });
  try {
    await promisify(execFile)(TAR, ['--format', 'zip', '-cf', temp, '-C', folder, ...(await readdir(folder))], { env: { ...process.env, COPYFILE_DISABLE: '1' } });
    await rename(temp, zip);
  } finally {
    await rm(temp, { force: true });
  }
}
