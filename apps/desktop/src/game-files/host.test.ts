import { deflateSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { inflate } from './host';

it('zlib 압축을 풀고, 깨진 것은 던진다', async () => {
  const data = Buffer.from('hello '.repeat(1000));
  expect(Buffer.from(await inflate(deflateSync(data))).equals(data)).toBe(true);
  await expect(inflate(Uint8Array.of(1, 2, 3))).rejects.toThrow();
});
