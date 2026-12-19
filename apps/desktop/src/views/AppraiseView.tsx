import { RECORD_IDLE_MS, type DisplayMode, type Rule, type TypeNote } from '@jupjup/core';
import { appraiseScreen, favoriteToggle, historySections, type TraderieFilter } from '@jupjup/ui-core';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import notesJson from '../../../../packages/rules/notes.json';
import { catalog } from '../data';
import { FavoriteButton, HistoryList, historyStore } from '../history';
import { ResultDetail, ResultLine } from './ResultCards';

const NOTES = notesJson as TypeNote[];

interface Props {
  mode: DisplayMode;
  rules: Rule[];
  /** 트레더리 판매 목록 조건 (상단 설정) */
  traderie: TraderieFilter;
}

/** 감정: 검색어 한 줄 → 결과 목록 + 고른 줄의 상세 (Raycast 와 같은 구성, 내용은 ui-core appraiseScreen) */
export function AppraiseView({ mode, rules, traderie }: Props) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(0);
  const screen = useMemo(() => appraiseScreen(catalog, { query, rules, notes: NOTES, mode, traderie }), [query, rules, mode, traderie]);

  // 묶음 순서는 ui-core 가 정한다. 규칙이 없는 묶음은 이유 한 줄
  const groups = useMemo(() => {
    let index = 0;
    return screen.groups.map((group) => ({
      group,
      lines: (group.empty ? [undefined] : group.items).map((item) => ({ group, item, index: index++ })),
    }));
  }, [screen]);
  const lines = groups.flatMap((g) => g.lines);
  const current = lines[picked] ?? lines[0];

  const input = useRef<HTMLInputElement>(null);
  const history = useSyncExternalStore(historyStore.subscribe, historyStore.get);
  const blank = !query.trim();
  const hasResults = screen.groups.length > 0;
  useEffect(() => {
    if (blank) return historyStore.endTyping();
    if (!hasResults) return;
    const id = setTimeout(() => historyStore.record(query, 'idle'), RECORD_IDLE_MS);
    return () => clearTimeout(id);
  }, [query, blank, hasResults]);
  const past = blank ? historySections(history) : [];
  const toggle = favoriteToggle(history, query, hasResults);

  const search = (text: string) => {
    setQuery(text);
    setPicked(0);
  };

  /** 검색창에서 ↑↓ 로 결과 고르기 (한글 조합 중에는 글자 확정이 먼저) */
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!step || e.nativeEvent.isComposing || !current) return;
    e.preventDefault();
    const next = Math.min(Math.max(current.index + step, 0), lines.length - 1);
    setPicked(next);
    document.querySelectorAll('.result-line')[next]?.scrollIntoView({ block: 'nearest' });
  };

  return (
    <main className="appraise">
      <div className="search-line">
        <input
          ref={input}
          className="search"
          autoFocus
          autoComplete="off"
          aria-label="감정할 아이템"
          placeholder="매직 모너크, 레어 반지, 에테 콜블 …"
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={onKeyDown}
        />
        {toggle && <FavoriteButton {...toggle} />}
      </div>
      <HistoryList
        sections={past}
        onPick={(q) => {
          search(q);
          input.current?.focus();
        }}
      />
      {screen.empty && !past.length && (
        <div className="empty">
          <b>{screen.empty.title}</b>
          {screen.empty.description && <p className="muted">{screen.empty.description}</p>}
          {screen.empty.suggestions?.map((a) => (
            <button key={a.payload} onClick={() => search(a.payload)}>
              {a.label}
            </button>
          ))}
        </div>
      )}
      {current && (
        <div className="results">
          <nav className="panel" aria-label="결과">
            {groups.map(({ group, lines }) => (
              <div key={group.key}>
                <h3>
                  {group.header.title} {group.header.subtitle && <span>{group.header.subtitle}</span>}
                </h3>
                {lines.map(({ item, index }) => (
                  <ResultLine key={item?.key ?? 'empty'} title={item?.title ?? group.empty!.title} item={item} selected={index === current.index} onSelect={() => setPicked(index)} />
                ))}
              </div>
            ))}
          </nav>
          {/* 상세에서 복사·링크를 누르면 결과를 쓴 것 */}
          <div className="panel" onClick={() => historyStore.record(query, 'used')}>
            <ResultDetail group={current.group} item={current.item} />
          </div>
        </div>
      )}
    </main>
  );
}
