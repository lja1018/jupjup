import { openGameFiles, type FileList } from '@jupjup/casc';
import { beforeAll, describe, expect, it } from 'vitest';
import { blte, fakeGame, text } from '../../casc/src/fake-game.test-helper';
import { extractConfirm, extractDoneText, extractProblem, extractProgressText, fileExtract, fileSizeText, gameFilesScreen } from './game-files-screen';

const file = (content: string) => ({ ...blte([{ mode: 'N', data: text(content) }]), size: content.length });
const open = async (paths: string[]) => (await openGameFiles(fakeGame(Object.fromEntries(paths.map((p) => [p, file(p)]))).host)).list;

const DATA = [
  'data/global/excel/weapons.txt', 'data/local/lng/strings/a.json', 'data/hd/items/items.json', 'data/hd/items/uniques.json', 'data/hd/items/sets.json',
  'data/hd/global/ui/items/weapon/a.sprite', 'data/hd/global/ui/items/armor/a.sprite', 'data/hd/global/ui/items/misc/a.sprite', 'data/global/ui/layouts/globaldatahd.json',
];

describe('게임 파일 화면', () => {
  let list: FileList;
  beforeAll(async () => {
    list = await open(DATA);
  });

  it('맨 위: 줍줍 데이터 꺼내기와 폴더. 전체 꺼내기는 없다', () => {
    const s = gameFilesScreen(list, { folder: '', query: '' });
    expect(s.title).toBe('9.9.12345');
    expect(s.data).toMatchObject({ title: '줍줍 데이터 한 번에 꺼내기', detail: `9개 · ${DATA.join('').length}B`, zip: 'jupjup-data-9.9.12345.zip' });
    expect(s.folders).toEqual([{ path: 'data/', name: 'data', count: '9개' }]);
    expect([s.parent, s.all]).toEqual([undefined, undefined]);
  });

  it('폴더 안: 위 폴더, 폴더째 꺼내기는 게임 안의 구조 그대로', () => {
    const s = gameFilesScreen(list, { folder: 'data/hd/items/', query: '' });
    expect(s.parent).toBe('data/hd/');
    expect(s.files.map((f) => f.name)).toEqual(['items.json', 'sets.json', 'uniques.json']);
    expect(s.all!.plan().map((x) => x.to)).toEqual(['items', 'sets', 'uniques'].map((n) => `9.9.12345/data/hd/items/${n}.json`));
    expect(s.all!.zip).toBe('9.9.12345-data-hd-items.zip');
    expect(gameFilesScreen(list, { folder: 'data/', query: '' }).parent).toBe('');
  });

  it('검색: 어느 폴더인지 함께, 하나뿐이면 모두 꺼내기 없음', () => {
    const s = gameFilesScreen(list, { folder: 'data/', query: '*.Sprite' });
    expect(s.files[0]).toMatchObject({ name: 'a.sprite', where: 'hd/global/ui/items/armor/' });
    expect(s.all!.title).toBe('검색 결과 3개 모두 꺼내기');
    expect(s.all!.zip).toBe('9.9.12345-data-sprite.zip');
    expect(fileExtract(list, s.files[0]!.file)).not.toHaveProperty('zip');
    expect(gameFilesScreen(list, { folder: '', query: 'weapons' }).all).toBeUndefined();
  });

  it('많으면 200개만 보이고 꺼내기는 전부', async () => {
    const many = await open(Array.from({ length: 205 }, (_, i) => `data/f${i}.txt`));
    const s = gameFilesScreen(many, { folder: '', query: 'txt' });
    expect(s.files.length).toBe(200);
    expect(s.more).toBe('205개 중 200개만 보입니다. 낱말을 더 쓰면 좁혀집니다');
    expect(s.all!.plan().length).toBe(205);
    // 줍줍 데이터에 필요한 파일이 없으면 이유를 보인다
    expect(gameFilesScreen(many, { folder: '', query: '' }).data).toHaveProperty('error');
  });

  it('문구', () => {
    expect([0, 999, 1000, 9960, 88_000_000, 999_600_000, 57_720_095_155].map(fileSizeText)).toEqual(['0B', '999B', '1.0KB', '10KB', '88MB', '1.0GB', '58GB']);
    expect(extractConfirm({ title: '', detail: '3개 · 1.0KB', zip: 'x.zip', plan: () => [] }, '/a')).toEqual({ title: '3개 · 1.0KB를 꺼낼까요?', message: '/a 에 x.zip 으로 저장합니다. 같은 이름의 파일이 있으면 바뀝니다.' });
    expect(extractProgressText({ done: 10, total: 1004, ratio: 0.256 })).toEqual({ title: '꺼내는 중 25%', message: '10 / 1,004개' });
    expect(extractDoneText(1004)).toBe('1,004개를 꺼냈습니다');
    expect(extractProblem({ done: 3, failed: [], cancelled: false })).toBeUndefined();
    expect(extractProblem({ done: 2, failed: [{ path: '3.4/a/b.txt', reason: '이유' }], cancelled: false })).toEqual({ title: '1개를 꺼내지 못해 저장하지 않았습니다', message: 'b.txt: 이유' });
    expect(extractProblem({ done: 2, failed: [], cancelled: true })).toMatchObject({ title: '그만뒀습니다' });
  });
});
