import {
  clearRecent,
  EMPTY_HISTORY,
  endTyping,
  parseSearchHistory,
  recordSearch,
  removeRecent,
  serializeSearchHistory,
  toggleFavorite,
  type FavoriteChange,
  type SearchHistory,
} from './history';

/** 실행 환경별로 주입하는 저장소 (UpdateHost 와 같은 방식: 글자 그대로 읽고 쓰고, 해석은 core) */
export interface SearchHistoryStorage {
  load(): Promise<string | null | undefined>;
  save(text: string): Promise<void>;
}

export interface SearchHistoryStore {
  /** 지금 기록. 저장소를 읽기 전이면 undefined */
  get(): SearchHistory | undefined;
  /** 바뀔 때마다 부른다. 돌려준 함수로 그만 듣는다 */
  subscribe(listener: () => void): () => void;
  record(query: string, how: 'idle' | 'used'): void;
  endTyping(): void;
  /** saved = 저장까지 됐는지 (안 됐으면 앱을 닫을 때 사라진다). 아직 읽기 전이면 읽은 뒤에 바꾼다 */
  toggleFavorite(query: string): Promise<{ change: FavoriteChange; saved: boolean }>;
  removeRecent(query: string): void;
  clearRecent(): void;
}

/**
 * 최근 검색·즐겨찾기를 들고 있다가 바뀌면 저장한다. 어떤 실패도 던지지 않는다 — 검색을 방해하지 않게.
 * 읽지 못했으면 이번 실행 동안만 기억하고 저장하지 않는다 (읽지 못한 기존 기록을 덮어쓰지 않게)
 */
export function createSearchHistoryStore(storage: SearchHistoryStorage): SearchHistoryStore {
  let history: SearchHistory | undefined;
  let readable = true;
  let saving: Promise<boolean> = Promise.resolve(true);
  const listeners = new Set<() => void>();

  const set = (next: SearchHistory) => {
    history = next;
    listeners.forEach((f) => f());
  };
  const loaded = (async () => {
    try {
      set(parseSearchHistory(await storage.load()));
    } catch {
      readable = false;
      set(EMPTY_HISTORY);
    }
  })();

  /** 바꾸고 저장한다. 저장은 순서대로 */
  function update(next: SearchHistory): Promise<boolean> {
    const prev = history!;
    if (next === prev) return saving;
    const text = serializeSearchHistory(next);
    const changed = text !== serializeSearchHistory(prev);
    set(next);
    if (!readable) return Promise.resolve(false);
    if (changed) saving = saving.then(() => storage.save(text)).then(() => true, () => false);
    return saving;
  }
  const change = (f: (h: SearchHistory) => SearchHistory) => void loaded.then(() => update(f(history!)));

  return {
    get: () => history,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    record: (query, how) => change((h) => recordSearch(h, query, how)),
    endTyping: () => change(endTyping),
    async toggleFavorite(query) {
      await loaded;
      const result = toggleFavorite(history!, query);
      return { change: result.change, saved: await update(result.history) };
    },
    removeRecent: (query) => change((h) => removeRecent(h, query)),
    clearRecent: () => change(clearRecent),
  };
}
