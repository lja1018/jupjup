import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { downloadExtension } from './unpack';

// zip 을 만들고 푸는 데 시스템 tar(bsdtar)를 쓴다 — Raycast 가 도는 macOS 에서만 시험
describe.skipIf(process.platform !== 'darwin')('확장 받아서 풀기', () => {
  const root = mkdtempSync(join(tmpdir(), 'jupjup-unpack-'));
  const dir = join(root, 'update');
  const options = { dir, version: '0.2.0', extensionName: 'jupjup-raycast' };
  let server: Server;
  let url: string;
  let data: Buffer;

  beforeAll(async () => {
    const src = join(root, 'src');
    mkdirSync(src);
    writeFileSync(join(src, 'package.json'), JSON.stringify({ name: 'jupjup-raycast' }));
    writeFileSync(join(src, 'appraise.js'), '// new');
    execFileSync('/usr/bin/tar', ['-a', '-cf', join(root, 'x.zip'), '-C', src, '.']);
    data = readFileSync(join(root, 'x.zip'));
    server = createServer((req, res) => (req.url === '/x.rayext' ? res.setHeader('content-length', data.length).end(data) : res.writeHead(404).end()));
    await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    server.close();
    rmSync(root, { recursive: true, force: true });
  });
  const asset = (path = '/x.rayext', sha256?: string) => ({ name: 'x.rayext', url: url + path, ...(sha256 ? { sha256 } : {}) });

  it('버전 폴더에 풀고 이전에 받은 것은 지운다', async () => {
    mkdirSync(join(dir, '0.1.5'), { recursive: true });
    const ratios: number[] = [];
    const folder = await downloadExtension(asset('/x.rayext', createHash('sha256').update(data).digest('hex')), { ...options, onProgress: (r) => ratios.push(r) });
    expect(folder).toBe(join(dir, '0.2.0'));
    expect(readFileSync(join(folder, 'appraise.js'), 'utf8')).toBe('// new');
    expect(ratios.at(-1)).toBe(1);
    expect(existsSync(join(dir, '0.1.5'))).toBe(false);
  });

  it('해시가 다르거나, 다른 확장이거나, 파일이 없으면 던진다', async () => {
    await expect(downloadExtension(asset('/x.rayext', '0'.repeat(64)), options)).rejects.toThrow('다릅니다');
    await expect(downloadExtension(asset(), { ...options, extensionName: 'other' })).rejects.toThrow('줍줍 확장이 아닌');
    await expect(downloadExtension(asset('/none'), options)).rejects.toThrow('404');
  });
});
