import { z } from 'zod';
import { normalizeSpaces } from '../i18n/text';
import { toKeystrokes } from '../i18n/typo';

/** 최근 검색 개수. 넘으면 오래된 것부터 버린다 */
export const RECENT_LIMIT = 10;
/** 즐겨찾기 개수. 사용자가 고른 것이라 넘어도 버리지 않고 더 넣지 않는다 */
export const FAVORITE_LIMIT = 20;
/** 결과가 있는 채로 입력이 이만큼 멈추면 검색한 것으로 본다 (ms) */
export const RECORD_IDLE_MS = 1000;
/** 이보다 긴 것은 검색어가 아니다 (잘못 붙여 넣은 글) */
const MAX_LENGTH = 100;

/** 한 번 이어서 입력하는 동안 (입력칸을 비우면 끝). 저장하지 않는다 */
interface TypingRun {
  /** 이번 입력에서 마지막으로 남긴 검색어 */
  query: string;
  /** 그 검색어를 남기기 전의 최근 검색 — 이어서 더 치면 여기에 새로 남긴다 */
  before: readonly string[];
}

/** 검색어는 즐겨찾기와 최근 검색 중 한쪽에만 있다 */
export interface SearchHistory {
  /** 넣은 순서 (자리가 바뀌지 않게) */
  favorites: readonly string[];
  /** 최근 것 먼저 */
  recent: readonly string[];
  run?: TypingRun;
}

export const EMPTY_HISTORY: SearchHistory = { favorites: [], recent: [] };

/** 같은 검색어인지 보는 키. 띄어쓰기 유무는 결과가 달라질 수 있어("콜블 6솟") 구분한다 */
const keyOf = (q: string) => normalizeSpaces(q).toLowerCase();
const has = (list: readonly string[], q: string) => list.some((x) => keyOf(x) === keyOf(q));
const without = (list: readonly string[], q: string) => list.filter((x) => keyOf(x) !== keyOf(q));
const pushRecent = (list: readonly string[], q: string) => [q, ...without(list, q)].slice(0, RECENT_LIMIT);
/** 이어서 친 것인지 ("몬" → "모너크"). 글자가 아니라 누른 자판 순서로 본다 */
const extendsQuery = (next: string, prev: string) => toKeystrokes(keyOf(next)).startsWith(toKeystrokes(keyOf(prev)));

export const isFavorite = (h: SearchHistory, query: string): boolean => has(h.favorites, query);

/**
 * 결과가 있는 검색어를 최근 검색에 남긴다.
 * - idle: 입력이 멈춤. 이어서 치면 앞부분 대신 남고, 지우는 중에 남은 앞부분과 자음 하나("ㅁ")는 남기지 않는다
 * - used: 결과를 실제로 씀 (복사·링크 …). 그대로 남기고, 뒤에 더 쳐도 지우지 않는다
 */
export function recordSearch(h: SearchHistory, input: string, how: 'idle' | 'used'): SearchHistory {
  const query = normalizeSpaces(input);
  if (!query || query.length > MAX_LENGTH) return h;
  const { run } = h;
  if (how === 'idle') {
    if (/^[ㄱ-ㅎㅏ-ㅣ]$/.test(query)) return h;
    if (run && extendsQuery(run.query, query)) return h;
  }
  const before = run && extendsQuery(query, run.query) ? run.before : h.recent;
  const recent = isFavorite(h, query) ? before : pushRecent(before, query);
  return { ...h, recent, run: { query, before: how === 'used' ? recent : before } };
}

/** 입력칸을 비웠거나 다른 검색어로 통째로 바꿈 — 다음 입력은 이어서 친 것으로 보지 않는다 */
export function endTyping(h: SearchHistory): SearchHistory {
  return h.run ? { favorites: h.favorites, recent: h.recent } : h;
}

export type FavoriteChange = 'added' | 'removed' | 'full';

/** 즐겨찾기에 넣거나 뺀다. 뺀 것은 최근 검색 맨 앞으로 (잘못 눌러도 사라지지 않게) */
export function toggleFavorite(h: SearchHistory, input: string): { history: SearchHistory; change: FavoriteChange } {
  const query = normalizeSpaces(input);
  if (isFavorite(h, query)) return { history: { favorites: without(h.favorites, query), recent: pushRecent(h.recent, query) }, change: 'removed' };
  if (!query || query.length > MAX_LENGTH || h.favorites.length >= FAVORITE_LIMIT) return { history: h, change: 'full' };
  return { history: { favorites: [...h.favorites, query], recent: without(h.recent, query) }, change: 'added' };
}

export function removeRecent(h: SearchHistory, query: string): SearchHistory {
  return { favorites: h.favorites, recent: without(h.recent, query) };
}

/** 최근 검색을 모두 지운다. 즐겨찾기는 그대로 */
export function clearRecent(h: SearchHistory): SearchHistory {
  return { favorites: h.favorites, recent: [] };
}

const listSchema = z.array(z.unknown()).catch([]);
const savedSchema = z.object({ favorites: listSchema, recent: listSchema });

/** 목록에서 쓸 수 있는 것만: 글자가 아닌 값·빈 값·중복을 빼고 개수를 맞춘다 */
function cleanList(list: unknown[], limit: number): string[] {
  const out: string[] = [];
  for (const x of list) {
    const q = typeof x === 'string' ? normalizeSpaces(x) : '';
    if (q && q.length <= MAX_LENGTH && !has(out, q)) out.push(q);
  }
  return out.slice(0, limit);
}

/** 저장된 글자 → 기록. 깨진 부분만 버린다 */
export function parseSearchHistory(text: string | null | undefined): SearchHistory {
  try {
    const saved = savedSchema.parse(JSON.parse(text ?? '{}'));
    const favorites = cleanList(saved.favorites, FAVORITE_LIMIT);
    return { favorites, recent: cleanList(saved.recent.filter((x) => typeof x !== 'string' || !has(favorites, x)), RECENT_LIMIT) };
  } catch {
    return EMPTY_HISTORY;
  }
}

export function serializeSearchHistory({ favorites, recent }: SearchHistory): string {
  return JSON.stringify({ favorites, recent });
}
