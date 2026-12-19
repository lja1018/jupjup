import { describe, expect, it } from 'vitest';
import {
  EMPTY_HISTORY, endTyping, FAVORITE_LIMIT, parseSearchHistory, RECENT_LIMIT, recordSearch, removeRecent, serializeSearchHistory, toggleFavorite, type SearchHistory,
} from './history';
import { createSearchHistoryStore } from './store';

const idle = (h: SearchHistory, ...qs: string[]) => qs.reduce((x, q) => recordSearch(x, q, 'idle'), h);
/** 따로따로 검색한 것 */
const searched = (...qs: string[]) => qs.reduce((x, q) => endTyping(idle(x, q)), EMPTY_HISTORY);

describe('최근 검색', () => {
  it('이어서 친 앞부분은 하나로 합친다 (조합 중인 글자·겹홀소리 포함)', () => {
    expect(idle(EMPTY_HISTORY, 'ㅁ', '모', '몬', '모너', '모너크').recent).toEqual(['모너크']);
    expect(idle(EMPTY_HISTORY, '고', '과', '광').recent).toEqual(['광']);
  });
  it('지우는 중에 남은 앞부분은 남기지 않고, 다른 검색어로 고치면 둘 다 남긴다', () => {
    expect(idle(EMPTY_HISTORY, '모너크', '모너', '모자').recent).toEqual(['모자', '모너크']);
  });
  it('전에 따로 찾은 것은 이번에 이어서 쳐도 그대로', () => {
    expect(idle(searched('모너크', '반지'), '모너크', '모너크 4솟').recent).toEqual(['모너크 4솟', '반지', '모너크']);
  });
  it('결과를 쓴 검색어는 뒤에 더 쳐도 남는다', () => {
    const used = recordSearch(idle(EMPTY_HISTORY, '모'), '모너크', 'used');
    expect(idle(used, '모너크 4', '모너크 4솟').recent).toEqual(['모너크 4솟', '모너크']);
  });
  it('중복은 맨 앞으로, 오래된 것은 버린다', () => {
    expect(searched('Monarch', '반지', ' monarch ').recent).toEqual(['monarch', '반지']);
    expect(searched(...Array.from({ length: RECENT_LIMIT + 3 }, (_, i) => `${i}번`)).recent).toHaveLength(RECENT_LIMIT);
  });
});

describe('즐겨찾기', () => {
  it('최근 검색과 겹치지 않고, 빼면 최근 검색 맨 앞으로', () => {
    const added = toggleFavorite(searched('모너크', '반지'), '모너크');
    expect(added).toMatchObject({ change: 'added', history: { favorites: ['모너크'], recent: ['반지'] } });
    expect(idle(added.history, '모너크').recent).toEqual(['반지']);
    expect(toggleFavorite(added.history, '모너크')).toEqual({ change: 'removed', history: { favorites: [], recent: ['모너크', '반지'] } });
  });
  it('가득 차면 있던 것을 버리지 않는다', () => {
    const full = { favorites: Array.from({ length: FAVORITE_LIMIT }, (_, i) => `${i}번`), recent: [] };
    expect(toggleFavorite(full, '모너크')).toEqual({ change: 'full', history: full });
  });
});

describe('저장된 값', () => {
  it('그대로 되읽고, 입력 중 상태는 저장하지 않는다', () => {
    const h = idle(toggleFavorite(EMPTY_HISTORY, '반지').history, '모너크');
    expect(parseSearchHistory(serializeSearchHistory(h))).toEqual({ favorites: ['반지'], recent: ['모너크'] });
  });
  it('깨진 부분만 버린다', () => {
    for (const x of [null, undefined, '', '{', '3', 'null', '[]']) expect(parseSearchHistory(x)).toEqual(EMPTY_HISTORY);
    expect(parseSearchHistory('{"favorites":"x","recent":["모너크",1,""," 모너크 ",null,"반지"]}')).toEqual({ favorites: [], recent: ['모너크', '반지'] });
    expect(parseSearchHistory('{"favorites":["반지"],"recent":["반지"]}')).toEqual({ favorites: ['반지'], recent: [] });
  });
});

describe('저장소', () => {
  const memory = (text: string | null = null) => {
    const saves: string[] = [];
    return { saves, load: async () => text, save: async (x: string) => void saves.push(x) };
  };
  it('읽기 전에 들어온 기록도 읽은 값에 더한다', async () => {
    const m = memory('{"recent":["반지"]}');
    const store = createSearchHistoryStore(m);
    expect(store.get()).toBeUndefined();
    store.record('모너크', 'idle');
    expect(await store.toggleFavorite('장갑')).toEqual({ change: 'added', saved: true });
    expect(store.get()).toEqual({ favorites: ['장갑'], recent: ['모너크', '반지'] });
    expect(JSON.parse(m.saves.at(-1)!)).toEqual({ favorites: ['장갑'], recent: ['모너크', '반지'] });
  });
  it('바뀐 것이 없으면 저장하지 않는다', async () => {
    const m = memory('{"recent":["모너크"]}');
    const store = createSearchHistoryStore(m);
    store.record('모너크', 'idle');
    store.endTyping();
    for (let i = 0; i < 10; i++) await Promise.resolve();
    expect(store.get()!.recent).toEqual(['모너크']);
    expect(m.saves).toEqual([]);
  });
  it('읽지 못하면 이번 동안만 기억하고 기존 기록을 덮어쓰지 않는다', async () => {
    const m = { ...memory(), load: () => Promise.reject(new Error('x')) };
    const store = createSearchHistoryStore(m);
    expect(await store.toggleFavorite('모너크')).toEqual({ change: 'added', saved: false });
    expect(store.get()!.favorites).toEqual(['모너크']);
    expect(m.saves).toEqual([]);
  });
  it('저장이 한 번 실패해도 다음 저장은 된다', async () => {
    let fail = true;
    const saves: string[] = [];
    const store = createSearchHistoryStore({
      load: async () => null,
      save: async (x) => { if (fail) throw new Error('x'); saves.push(x); },
    });
    expect((await store.toggleFavorite('모너크')).saved).toBe(false);
    fail = false;
    expect((await store.toggleFavorite('반지')).saved).toBe(true);
    store.clearRecent();
    expect(parseSearchHistory(saves.at(-1)).favorites).toEqual(['모너크', '반지']);
    expect(removeRecent(searched('모너크', '반지'), '반지').recent).toEqual(['모너크']);
  });
});
