import { FAVORITE_LIMIT, isFavorite, type FavoriteChange, type SearchHistory } from '@jupjup/core';
import type { SearchAction } from './layout';

/** 최근 검색·즐겨찾기 문구 (플러그인 공용) */
export const HISTORY_TEXT = {
  search: '이 검색어로 찾기',
  removeRecent: '최근 검색에서 지우기',
  clearRecent: '최근 검색 모두 지우기',
  clearConfirm: { title: '최근 검색을 모두 지울까요?', message: '즐겨찾기는 그대로 둡니다.', confirm: '지우기' },
} as const;

export interface HistoryItem {
  query: string;
  /** 고르면 검색어를 이것으로 바꾼다 */
  action: SearchAction;
  /** 즐겨찾기에 넣거나 빼는 동작 */
  toggle: FavoriteToggle;
}

export interface HistorySection {
  key: 'favorites' | 'recent';
  title: string;
  items: HistoryItem[];
}

/** 빈 검색 화면에 보일 묶음: 즐겨찾기 → 최근 검색. 기록이 없는 묶음은 빠지고, 둘 다 없으면 빈 목록 (전처럼 안내만) */
export function historySections(h: SearchHistory | undefined): HistorySection[] {
  if (!h) return [];
  const item = (favorite: boolean) => (query: string): HistoryItem => ({ query, action: { id: 'search', label: query, payload: query }, toggle: toggleOf(query, favorite) });
  const sections: HistorySection[] = [
    { key: 'favorites', title: '즐겨찾기', items: h.favorites.map(item(true)) },
    { key: 'recent', title: '최근 검색', items: h.recent.map(item(false)) },
  ];
  return sections.filter((s) => s.items.length > 0);
}

export interface FavoriteToggle {
  query: string;
  favorite: boolean;
  label: string;
}

const toggleOf = (query: string, favorite: boolean): FavoriteToggle => ({ query, favorite, label: favorite ? '즐겨찾기에서 빼기' : '즐겨찾기에 추가' });

/** 지금 검색어를 즐겨찾기에 넣거나 빼는 동작. 결과가 없는 검색어는 빼기만 된다 */
export function favoriteToggle(h: SearchHistory | undefined, query: string, hasResults: boolean): FavoriteToggle | undefined {
  const q = query.trim();
  if (!h || !q) return undefined;
  const favorite = isFavorite(h, q);
  if (!favorite && !hasResults) return undefined;
  return toggleOf(q, favorite);
}

/** 즐겨찾기를 바꾼 뒤의 알림 */
export function favoriteNotice(query: string, { change, saved }: { change: FavoriteChange; saved: boolean }): { ok: boolean; title: string; message: string } {
  if (change === 'full') return { ok: false, title: `즐겨찾기는 ${FAVORITE_LIMIT}개까지입니다`, message: '쓰지 않는 것을 빼고 다시 추가하세요' };
  const title = change === 'added' ? '즐겨찾기에 추가했습니다' : '즐겨찾기에서 뺐습니다';
  return saved ? { ok: true, title, message: query } : { ok: false, title: '즐겨찾기를 저장하지 못했습니다', message: '앱을 닫으면 이번에 바꾼 것이 사라집니다' };
}
