import { RECORD_IDLE_MS, type DisplayMode, type Rule, type TypeNote } from '@jupjup/core';
import { appraiseScreen, CARD_COLOR, favoriteToggle, historySections, type Action, type Card, type ResultGroup, type TraderieFilter } from '@jupjup/ui-core';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import notesJson from '../../../../packages/rules/notes.json';
import { catalog } from '../data';
import { FavoriteButton, HistoryList, historyStore } from '../history';
import { arrowKey, keepsArrows, moveFocus } from '../keyboard';
import { readUrlParam, writeUrlParam } from '../url-state';
import { CardView } from './CardView';

const NOTES = notesJson as TypeNote[];

interface Props {
  mode: DisplayMode;
  rules: Rule[];
  /** 트레더리 판매 목록 조건 (상단 설정) */
  traderie: TraderieFilter;
  /** 데스크톱 앱의 전역 단축키를 누를 때마다 바뀜 → 검색창에 포커스하고 검색어 전체 선택 (바로 새로 입력) */
  summoned?: number;
}

/** 왼쪽 목록의 이름표 하나와 고르면 보일 카드 */
interface Line {
  key: string;
  title: string;
  /** 이름 옆 작은 글자 (같은 이름이 여럿일 때의 핵심 옵션, "3솟", "기준 없음") */
  small?: string;
  tooltip?: string;
  color: string;
  card: Card | undefined;
  hint: string;
  actions: Action[];
}

const COMPARE_HINT = '이름표를 골라 자세히 보기';
const CARD_HINT = '클릭으로 이름 복사';

/** 묶음 → 이름표: 전체 비교(용도가 여럿일 때) → 용도들. 보여 줄 기준이 없으면 아이템 이름이나 이유 하나 */
function groupLines(g: ResultGroup): Line[] {
  const colorOf = (card?: Card) => {
    // 그림이 있는 카드는 이름이 첫 조각이 아니다
    const name = card?.blocks.find((b) => b.kind === 'line');
    return CARD_COLOR[name ? name.line.tone : 'name'];
  };
  if (g.empty) {
    const { title, mark, card } = g.empty;
    return [{ key: `${g.key}:empty`, title, ...(mark ? { small: mark } : {}), color: mark ? colorOf(card) : CARD_COLOR.hint, card, hint: CARD_HINT, actions: g.actions }];
  }
  return [
    ...(g.compare ? [{ key: `${g.key}:compare`, title: g.compare.title, color: CARD_COLOR.text, card: g.compare.card, hint: COMPARE_HINT, actions: [] }] : []),
    ...g.items.map((x): Line => {
      const twin = g.items.some((o) => o !== x && o.title === x.title);
      const small = [twin ? x.subtitle : undefined, ...x.accessories.map((a) => a.text)].filter(Boolean).join(' · ');
      return { key: x.key, title: x.title, ...(small ? { small } : {}), tooltip: [x.subtitle, x.tooltip].filter(Boolean).join('\n'), color: colorOf(x.card), card: x.card, hint: CARD_HINT, actions: [...x.actions, ...g.actions] };
    }),
  ];
}

/** 감정: 검색어 한 줄 → 결과 목록 + 고른 줄의 상세 (Raycast 와 같은 구성, 내용은 ui-core appraiseScreen). 게임 화면처럼 테마와 상관없이 어둡다 */
export function AppraiseView({ mode, rules, traderie, summoned = 0 }: Props) {
  const [query, setQuery] = useState(() => readUrlParam('q'));
  const [picked, setPicked] = useState(0);
  const screen = useMemo(() => appraiseScreen(catalog, { query, rules, notes: NOTES, mode, traderie }), [query, rules, mode, traderie]);

  // 묶음 순서는 ui-core 가 정한다. 이름표 번호는 묶음을 넘어 이어진다 (↑↓)
  const groups = useMemo(() => {
    let index = 0;
    return screen.groups.map((group) => ({
      group,
      lines: groupLines(group).map((line) => ({ ...line, index: index++ })),
    }));
  }, [screen]);
  const lines = groups.flatMap((g) => g.lines);
  const current = lines[picked] ?? lines[0];

  const input = useRef<HTMLInputElement>(null);
  const history = useSyncExternalStore(historyStore.subscribe, historyStore.get);
  useEffect(() => {
    if (summoned) input.current?.select();
  }, [summoned]);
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

  // 주소에 검색어 (입력이 잠깐 멈췄을 때)
  useEffect(() => {
    const id = setTimeout(() => writeUrlParam('q', query), 300);
    return () => clearTimeout(id);
  }, [query]);

  const search = (text: string) => {
    setQuery(text);
    setPicked(0);
  };

  /**
   * 방향키 (검색창 밖에서도): ↑↓ 이름표 하나씩, ←→ 묶음 건너뛰기 (← 는 지금 묶음의 첫 이름표가 먼저).
   * 검색창 안의 ←→ 는 글자 커서. 빈 검색 화면에서는 ↑↓ 로 최근 검색·즐겨찾기를 고르고 Enter 로 찾기
   */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = arrowKey(e);
      if (!key || keepsArrows(document.activeElement, key.vertical)) return;
      if (!current) {
        if (!key.vertical) return;
        const picks = [...document.querySelectorAll<HTMLElement>('.history .entry > button:first-child')];
        if (input.current && moveFocus([input.current, ...picks], key.step)) e.preventDefault();
        return;
      }
      e.preventDefault();
      let next: number;
      if (key.vertical) next = Math.min(Math.max(current.index + key.step, 0), lines.length - 1);
      else {
        const at = groups.findIndex((g) => g.lines.includes(current));
        const first = groups[at]!.lines[0]!.index;
        next = key.step < 0 && current.index !== first ? first : (groups[at + key.step]?.lines[0]?.index ?? current.index);
      }
      setPicked(next);
      // 이름표를 누른 뒤라면 포커스도 따라간다 (Enter·Space 가 고른 이름표에)
      const tag = document.querySelectorAll<HTMLElement>('.name-tag')[next];
      if (document.activeElement?.classList.contains('name-tag')) tag?.focus();
      else tag?.scrollIntoView({ block: 'nearest' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, groups, lines.length]);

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
          <nav aria-label="결과">
            {groups.map(({ group, lines }) => (
              <div key={group.key}>
                {/* 묶음이 하나면 검색어와 같은 말이라 제목을 두지 않는다 */}
                {groups.length > 1 && <h3>{[group.header.title, group.header.subtitle].filter(Boolean).join(' ')}</h3>}
                {lines.map((x) => (
                  <button key={x.key} type="button" className="name-tag" style={{ color: x.color }} aria-pressed={x.index === current.index} title={x.tooltip} onClick={() => setPicked(x.index)}>
                    {x.title}
                    {x.small && <small>{x.small}</small>}
                  </button>
                ))}
              </div>
            ))}
          </nav>
          {/* 상세에서 복사·링크를 누르면 결과를 쓴 것 */}
          <div onClick={() => historyStore.record(query, 'used')}>
            {current.card && <CardView card={current.card} hint={current.hint} actions={current.actions} />}
          </div>
        </div>
      )}
    </main>
  );
}
