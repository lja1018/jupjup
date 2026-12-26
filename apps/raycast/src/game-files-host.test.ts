import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { nodeCascHost, nodeFileWriter, zipFolder } from './game-files-host';
import { TAR } from './unpack';

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'jupjup-casc-'));
});
afterAll(() => rm(dir, { recursive: true, force: true }));

describe('게임 파일 Node 구현', () => {
  let server: Server;
  let url: string;
  beforeAll(async () => {
    server = createServer((req, res) => {
      const m = /bytes=(\d+)-(\d+)/.exec(req.headers.range ?? '');
      if (m && req.url === '/ok') res.writeHead(206).end('0123456789'.slice(Number(m[1]), Number(m[2]) + 1));
      else res.end('0123456789');
    });
    await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => void server.close());

  it('범위 [시작, 끝) 만 받고, 서버가 범위를 무시하면 던진다', async () => {
    const host = nodeCascHost(dir);
    expect(Buffer.from(await host.fetch(`${url}/ok`, [2, 5])).toString()).toBe('234');
    expect((await host.fetch(`${url}/ok`)).length).toBe(10);
    await expect(host.fetch(`${url}/ignores`, [2, 5])).rejects.toThrow('HTTP 200');
  });

  it('압축 풀기: 알려 준 크기를 넘으면 던진다', async () => {
    const host = nodeCascHost(dir);
    const packed = deflateSync(Buffer.from('hello'));
    expect(Buffer.from(await host.inflate(packed, 5)).toString()).toBe('hello');
    await expect(host.inflate(packed, 4)).rejects.toThrow();
  });

  it('목록 캐시: 없으면 undefined, 쓰고 읽기', async () => {
    const host = nodeCascHost(join(dir, 'cache'));
    expect(await host.readCache()).toBeUndefined();
    await host.writeCache(Uint8Array.of(1, 2));
    expect([...(await host.readCache())!]).toEqual([1, 2]);
  });

  it('저장: 폴더를 만들고, 다 써야 제 이름으로. 그만두면 남기지 않는다', async () => {
    const writer = nodeFileWriter(dir);
    const out = await writer.create('a/b/c.txt');
    await out.write(Buffer.from('x'));
    await out.write(Buffer.from('y'));
    await expect(stat(join(dir, 'a/b/c.txt'))).rejects.toThrow();
    await out.finish();
    expect(await readFile(join(dir, 'a/b/c.txt'), 'utf8')).toBe('xy');
    const dropped = await writer.create('a/b/d.txt');
    await dropped.write(Buffer.from('x'));
    await dropped.discard();
    expect(await readdir(join(dir, 'a/b'))).toEqual(['c.txt']);
  });

  // 앱이 도는 macOS·Windows 의 기본 tar(bsdtar)만 zip 을 만든다 (Linux 의 GNU tar 는 못 함)
  it.skipIf(process.platform === 'linux')('zip: 폴더 구조 그대로 묶고 다른 것은 남기지 않는다', async () => {
    const folder = join(dir, 'zip-in');
    await mkdir(join(folder, 'raw/1.0/excel'), { recursive: true });
    await writeFile(join(folder, 'raw/1.0/excel/a.txt'), 'hello');
    const zip = join(dir, 'zip-out/a.zip');
    await zipFolder(folder, zip);
    expect(await readdir(join(dir, 'zip-out'))).toEqual(['a.zip']);
    expect((await readFile(zip)).toString('latin1', 0, 2)).toBe('PK');
    const names = execFileSync(TAR, ['-tf', zip]).toString().trim().split(/\r?\n/);
    expect(names.filter((n) => !n.endsWith('/'))).toEqual(['raw/1.0/excel/a.txt']);
  });
});
