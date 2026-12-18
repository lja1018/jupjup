import { expect, it } from 'vitest';
import { favoriteNotice, favoriteToggle, historySections } from './history-screen';

it('즐겨찾기 → 최근 검색 순서로, 빈 묶음은 뺀다', () => {
  const s = historySections({ favorites: ['반지'], recent: ['모너크'] });
  expect(s.map((x) => [x.title, x.items.map((i) => [i.action.payload, i.toggle.favorite])])).toEqual([['즐겨찾기', [['반지', true]]], ['최근 검색', [['모너크', false]]]]);
  expect(historySections({ favorites: [], recent: ['모너크'] }).map((x) => x.key)).toEqual(['recent']);
  expect(historySections(undefined)).toEqual([]);
});

it('결과가 없는 검색어는 빼기만 된다', () => {
  const h = { favorites: ['반지'], recent: [] };
  expect(favoriteToggle(h, '없는것', false)).toBeUndefined();
  expect(favoriteToggle(h, '모너크 ', true)).toEqual({ query: '모너크', favorite: false, label: '즐겨찾기에 추가' });
  expect(favoriteToggle(h, '반지', false)?.favorite).toBe(true);
  expect(favoriteToggle(h, ' ', true)).toBeUndefined();
});

it('저장하지 못했거나 가득 찼으면 실패로 알린다', () => {
  expect(favoriteNotice('반지', { change: 'added', saved: true }).ok).toBe(true);
  expect(favoriteNotice('반지', { change: 'added', saved: false }).ok).toBe(false);
  expect(favoriteNotice('반지', { change: 'full', saved: true }).ok).toBe(false);
});
