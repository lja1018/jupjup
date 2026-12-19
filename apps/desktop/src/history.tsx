import { createSearchHistoryStore } from '@jupjup/core';
import { favoriteNotice, HISTORY_TEXT as T, type FavoriteToggle, type HistorySection } from '@jupjup/ui-core';
import { showNotice } from './Copyable';

const STATE_KEY = 'jupjup.search.history';

/** 최근 검색·즐겨찾기 (로직은 core, 여기는 저장과 그리기만) */
export const historyStore = createSearchHistoryStore({
  load: async () => localStorage.getItem(STATE_KEY),
  save: async (text) => localStorage.setItem(STATE_KEY, text),
});

export function FavoriteButton({ query, favorite, label }: FavoriteToggle) {
  const toggle = async () => showNotice(favoriteNotice(query, await historyStore.toggleFavorite(query)));
  return (
    <button className="link" title={label} aria-label={label} aria-pressed={favorite} onClick={toggle}>
      {favorite ? '★' : '☆'}
    </button>
  );
}

/** 빈 검색 화면의 목록. 누르면 그 검색어로 찾기 */
export function HistoryList({ sections, onPick }: { sections: HistorySection[]; onPick: (query: string) => void }) {
  const clear = () => {
    if (window.confirm(`${T.clearConfirm.title}\n${T.clearConfirm.message}`)) historyStore.clearRecent();
  };
  return sections.map((s) => (
    <div key={s.key} className="history">
      <h3>
        {s.title}
        {s.key === 'recent' && <button className="link" onClick={clear}>{T.clearRecent}</button>}
      </h3>
      {s.items.map((x) => (
        <div key={x.query} className="entry">
          <button title={T.search} onClick={() => onPick(x.action.payload)}>{x.action.label}</button>
          <FavoriteButton {...x.toggle} />
          {s.key === 'recent' && <button className="link" title={T.removeRecent} aria-label={T.removeRecent} onClick={() => historyStore.removeRecent(x.query)}>×</button>}
        </div>
      ))}
    </div>
  ));
}
