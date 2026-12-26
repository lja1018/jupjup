import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync, inflateSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { nodeCascHost, nodeFileWriter } from './game-files-host';
import { encodePng } from './png';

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
});

it('PNG: 줄마다 필터 바이트가 붙고 확인값이 맞다', () => {
  const rgba = Uint8Array.from({ length: 2 * 3 * 4 }, (_, i) => i);
  const png = encodePng(2, 3, rgba);
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([2, 3]);
  const size = png.readUInt32BE(33);
  expect(png.toString('latin1', 37, 41)).toBe('IDAT');
  expect(png.readUInt32BE(41 + size)).toBe(crc32(png.subarray(37, 41 + size)));
  const raw = inflateSync(png.subarray(41, 41 + size));
  expect([...raw.subarray(0, 9)]).toEqual([0, ...rgba.subarray(0, 8)]);
  expect(raw.length).toBe(27);
});
