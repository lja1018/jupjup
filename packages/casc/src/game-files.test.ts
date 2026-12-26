import { describe, expect, it } from 'vitest';
import { ascii, asciiBytes, concat, hex } from './bytes';
import { extractFiles, extractItems, jupjupDataItems, safePath } from './extract';
import { blte, fakeGame, memoryWriter, plainBlte, text, VERSION, type Packed } from './fake-game.test-helper';
import { CDN_HOSTS, openGameFiles } from './game-files';
import { md5 } from './md5';
import { parseSprite } from './sprite';

const file = (content: string, mode = 'Z'): Packed & { size: number } => ({ ...blte([{ mode, data: text(content) }]), size: content.length });
const plain = (content: string) => ({ ...plainBlte(text(content)), size: content.length });

const FILES = {
  'data/global/excel/weapons.txt': file('name\tcode\nAxe\taxe'),
  'data/global/excel/armor.txt': { ...blte([{ mode: 'N', data: text('name\t') }, { mode: 'Z', data: text('ac') }]), size: 7 },
  'data/global/excel/base/weapons.txt': plain('old'),
  'data/global/ui/layouts/globaldatahd.json': file('{}'),
  'data/local/lng/strings/item-names.json': file('[1]'),
  'data/hd/items/items.json': file('[2]'),
  'data/hd/items/uniques.json': file('[3]'),
  'data/hd/items/sets.json': file('[4]'),
  'data/hd/items/other.json': file('[5]'),
  'data/hd/global/ui/items/weapon/axe/axe.sprite': file('w'),
  'data/hd/global/ui/items/armor/cap.sprite': file('a'),
  'data/hd/global/ui/items/misc/charm/charm_large.sprite': file('m'),
  'locales/data/kokr/voice.flac': file('voice', 'N'),
};
const LOOSE = ['locales/data/kokr/voice.flac'];
const open = async (game = fakeGame(FILES, LOOSE)) => ({ game, files: await openGameFiles(game.host) });

describe('MD5', () => {
  it.each([
    ['', 'd41d8cd98f00b204e9800998ecf8427e'],
    ['abc', '900150983cd24fb0d6963f7d28e17f72'],
    ['12345678901234567890123456789012345678901234567890123456789012345678901234567890', '57edf4a22be3c955ac49da2e2107b67a'],
  ])('RFC 1321 의 예 %j', (input, want) => expect(hex(md5(asciiBytes(input)))).toBe(want));

  it('끝 블록 경계(55·56·64자)', () => {
    expect([55, 56, 64].map((n) => hex(md5(asciiBytes('a'.repeat(n)))))).toEqual(['ef1772b6dff9a122358552954ad0df65', '3b0c8ac703f828b04c6c197006d17218', '014842d480b571495a4a0363793f7367']);
  });
});

describe('파일 목록', () => {
  it('data: 를 뗀 경로로 모두, 경로 순', async () => {
    const { files } = await open();
    expect(files.version).toBe(VERSION);
    expect(Array.from({ length: files.list.length }, (_, i) => files.list.path(i))).toEqual(Object.keys(FILES).sort());
  });

  it('폴더 안', async () => {
    const { list } = (await open()).files;
    expect(list.children('').folders.map((f) => [f.path, f.count])).toEqual([['data/', 12], ['locales/', 1]]);
    const excel = list.children('data/global/excel/');
    expect(excel.folders).toEqual([{ path: 'data/global/excel/base/', name: 'base', count: 1 }]);
    expect(excel.files.map((i) => list.path(i))).toEqual(['data/global/excel/armor.txt', 'data/global/excel/weapons.txt']);
    expect(list.children('data/none/')).toEqual({ folders: [], files: [] });
  });

  it('검색: 이름이 같은 것부터, 낱말은 모두, 폴더 안에서만', async () => {
    const { list } = (await open()).files;
    const search = (q: string, folder?: string) => list.search(q, folder).map((i) => list.path(i));
    expect(search('weapons')).toEqual(['data/global/excel/base/weapons.txt', 'data/global/excel/weapons.txt']);
    expect(search('ITEMS json')).toEqual(['data/hd/items/items.json', 'data/hd/items/other.json', 'data/hd/items/sets.json', 'data/hd/items/uniques.json']);
    expect(search('*.txt', 'data/global/excel/base/')).toEqual(['data/global/excel/base/weapons.txt']);
    expect(search('data:data/global/excel armor')).toEqual(['data/global/excel/armor.txt']);
    // 앞 파일 이름의 끝과 다음 이름의 처음이 이어져 맞는 일은 없다
    expect(search('txtdata')).toEqual([]);
    expect(search('도끼')).toEqual([]);
    expect(search('  ')).toEqual([]);
  });

  it('같은 버전이면 캐시로 열고, 다시 받기·깨진 캐시는 새로 받는다', async () => {
    const { game, files } = await open();
    const first = game.requests.length;
    const cached = await openGameFiles(game.host);
    expect(game.requests.length).toBe(first + 1); // 버전 확인만
    expect(cached.list.length).toBe(files.list.length);
    expect(ascii(await cached.read(cached.list.find('data/hd/items/sets.json')))).toBe('[4]');
    await openGameFiles(game.host, { refresh: true });
    expect(game.requests.length).toBe(first * 2 + 2); // 위에서 읽은 파일 하나 포함
    game.cache.data = game.cache.data!.slice(0, -1);
    await openGameFiles(game.host);
    expect(game.requests.length).toBe(first * 3 + 2);
  });

  it('4바이트 자리에 맞지 않는 버퍼로 받은 캐시도 읽는다', async () => {
    const { game } = await open();
    const shifted = new Uint8Array(game.cache.data!.length + 1);
    shifted.set(game.cache.data!, 1);
    game.cache.data = shifted.subarray(1);
    const before = game.requests.length;
    expect((await openGameFiles(game.host)).list.length).toBe(Object.keys(FILES).length);
    expect(game.requests.length).toBe(before + 1);
  });

  it('캐시를 못 써도 열린다', async () => {
    const game = fakeGame(FILES);
    game.host.readCache = game.host.writeCache = async () => {
      throw new Error('디스크 오류');
    };
    expect((await openGameFiles(game.host)).list.length).toBe(Object.keys(FILES).length);
  });
});

describe('파일 읽기', () => {
  it('압축·여러 조각·조각표 없음·묶음 밖 파일', async () => {
    const { files } = await open();
    const read = async (p: string) => ascii(await files.read(files.list.find(p)));
    expect(await read('data/global/excel/weapons.txt')).toBe('name\tcode\nAxe\taxe');
    expect(await read('data/global/excel/armor.txt')).toBe('name\tac');
    expect(await read('data/global/excel/base/weapons.txt')).toBe('old');
    expect(await read('locales/data/kokr/voice.flac')).toBe('voice');
  });

  it('큰 파일은 나눠 받는다', async () => {
    const chunks = Array.from({ length: 3 }, (_, i) => ({ mode: 'N', data: new Uint8Array(3 * 1024 * 1024).fill(i + 1) }));
    const { game, files } = await open(fakeGame({ 'data/big.bin': { ...blte(chunks), size: 9 * 1024 * 1024 } }));
    const before = game.requests.length;
    const data = await files.read(0);
    expect(hex(md5(data))).toBe(hex(md5(concat(chunks.map((c) => c.data)))));
    expect(game.requests.length - before).toBe(4); // 조각표 + 조각 셋
    // 미리보기는 앞부분만
    expect((await files.readStart(0, 100)).length).toBe(3 * 1024 * 1024);
    expect(game.requests.length - before).toBe(6);
  });

  it('한 서버가 실패하면 다른 서버로', async () => {
    const game = fakeGame(FILES);
    const { fetch } = game.host;
    game.host.fetch = async (url, range) => {
      if (url.startsWith(CDN_HOSTS[0])) throw new Error('HTTP 503');
      return fetch(url, range);
    };
    expect((await openGameFiles(game.host)).list.length).toBe(Object.keys(FILES).length);
  });

  it('깨진 데이터와 암호화된 파일은 이유를 알린다', async () => {
    const { game, files } = await open(fakeGame({ 'data/a.txt': file('hello', 'N'), 'data/e.txt': file('secret', 'E') }));
    await expect(files.read(1)).rejects.toThrow('암호화');
    for (const [k, v] of game.server) if (k.startsWith('tpr/osi/data')) v[12 + 24 + 2]! ^= 1; // 첫 파일의 내용
    await expect(files.read(0)).rejects.toThrow('깨졌습니다');
  });

  it('위치를 모르는 파일이 있어도 목록은 열린다', async () => {
    const { files } = await open(fakeGame({ 'data/a.txt': file('hello'), 'data/lost.txt': file('lost') }, [], ['data/lost.txt']));
    expect(ascii(await files.read(0))).toBe('hello');
    await expect(files.read(1)).rejects.toThrow('위치가 없습니다');
  });

  it('깨진 묶음 목록으로는 열지 않는다', async () => {
    const game = fakeGame(FILES);
    for (const [k, v] of game.server) if (k.endsWith('.index')) v[20]! ^= 1;
    await expect(openGameFiles(game.host)).rejects.toThrow('묶음 목록이 깨졌습니다');
  });
});

describe('꺼내기', () => {
  it('줍줍 데이터는 raw/<버전>/ 구조로, 필요한 것만', async () => {
    const { files } = await open();
    const { writer, files: saved } = memoryWriter();
    const result = await extractFiles(files, jupjupDataItems(files.list), writer);
    expect(result).toEqual({ done: 10, failed: [], cancelled: false });
    expect([...saved.keys()].map((k) => k.replace(`raw/${VERSION}/`, '')).sort()).toEqual([
      'excel/armor.txt', 'excel/weapons.txt', 'hd/items/items.json', 'hd/items/sets.json', 'hd/items/uniques.json',
      'hd/ui/items/armor/cap.sprite', 'hd/ui/items/misc/charm/charm_large.sprite', 'hd/ui/items/weapon/axe/axe.sprite',
      'layouts/globaldatahd.json', 'strings/item-names.json',
    ]);
  });

  it('필요한 종류가 하나라도 없으면 시작하지 않는다', async () => {
    const { 'data/hd/items/sets.json': _, ...rest } = FILES;
    const { files } = await open(fakeGame(rest));
    expect(() => jupjupDataItems(files.list)).toThrow('구조가 달라졌습니다');
  });

  it('게임 안의 폴더 구조 그대로. 하나가 실패해도 나머지는 저장', async () => {
    const { files } = await open(fakeGame({ 'data/a/x.txt': file('hello'), 'data/a/y.txt': file('secret', 'E') }));
    const { writer, files: saved, discarded } = memoryWriter();
    const progress: number[] = [];
    const result = await extractFiles(files, extractItems(files.list, [0, 1]), writer, { onProgress: (p) => progress.push(p.ratio) });
    expect(ascii(saved.get(`${VERSION}/data/a/x.txt`)!)).toBe('hello');
    expect(result).toEqual({ done: 1, failed: [{ path: `${VERSION}/data/a/y.txt`, reason: '암호화된 파일이라 열 수 없습니다' }], cancelled: false });
    expect(discarded).toEqual([`${VERSION}/data/a/y.txt`]);
    expect(progress.at(-1)).toBe(1);
  });

  it('취소하면 새로 받지 않는다', async () => {
    const { files } = await open();
    const { writer, files: saved } = memoryWriter();
    const result = await extractFiles(files, jupjupDataItems(files.list), writer, { isCancelled: () => true });
    expect(result).toEqual({ done: 0, failed: [], cancelled: true });
    expect(saved.size).toBe(0);
  });

  it('저장 폴더 밖이나 Windows 에서 못 쓰는 이름은 막는다', () => {
    expect(safePath('3.4/data/a.txt')).toBe('3.4/data/a.txt');
    for (const bad of ['../a', '/a', 'a//b', 'a/..', 'a\\b', 'c:/a', 'a/nul.txt', 'a/b.']) expect(() => safePath(bad), bad).toThrow('저장할 수 없는');
  });
});

describe('그림', () => {
  const sprite = (version: number, w: number, h: number, frames: number) => {
    const b = new Uint8Array(40 + w * h * 4);
    const v = new DataView(b.buffer);
    b.set(text('SpA1'));
    v.setUint16(4, version, true);
    v.setUint32(8, w, true);
    v.setUint32(12, h, true);
    v.setUint32(20, frames, true);
    return b.fill(7, 40);
  };
  it('크기·장 수·점', () => {
    expect(parseSprite(sprite(31, 4, 2, 2))).toEqual({ width: 4, height: 2, frames: 2, rgba: new Uint8Array(32).fill(7) });
  });
  it('압축된 것·잘린 것·다른 형식은 던진다', () => {
    expect(() => parseSprite(sprite(61, 4, 2, 1))).toThrow('압축된 그림');
    expect(() => parseSprite(sprite(31, 4, 2, 1).slice(0, 50))).toThrow('깨졌습니다');
    expect(() => parseSprite(text('hello'))).toThrow('그림 형식이 아닙니다');
  });
});
