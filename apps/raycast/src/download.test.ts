import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { download } from './download';

describe('받기 시간 제한', () => {
  const STALL = 500;
  let server: Server;
  let url: string;

  /** 100ms 마다 한 글자씩 — 전체(1초)는 제한보다 길지만 멈춘 적은 없다 */
  function slow(res: ServerResponse) {
    res.setHeader('content-length', 10);
    let sent = 0;
    const timer = setInterval(() => {
      res.write('x');
      if (++sent < 10) return;
      clearInterval(timer);
      res.end();
    }, 100);
  }

  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.url === '/slow') slow(res);
      else if (req.url === '/stall') res.setHeader('content-length', 10).write('x');
      else if (req.url === '/none') res.writeHead(404).end();
      // 그 밖(/silent)에는 응답하지 않는다
    });
    await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  it('느려도 계속 오고 있으면 끝까지 받는다', async () => {
    const ratios: number[] = [];
    const data = await download(`${url}/slow`, { stallTimeout: STALL, onProgress: (r) => ratios.push(r) });
    expect(data.toString()).toBe('x'.repeat(10));
    expect(ratios.at(-1)).toBe(1);
  });

  it.each(['/stall', '/silent'])('%s: 받다가 멈추거나 응답이 없으면 이유를 알리며 실패한다', async (path) => {
    await expect(download(url + path, { stallTimeout: STALL })).rejects.toThrow('받은 것이 없어');
  });

  it('멈춘 것이 아닌 실패는 원래 이유 그대로', async () => {
    await expect(download(`${url}/none`, { stallTimeout: STALL })).rejects.toThrow('404');
  });
});
