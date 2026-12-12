import { LOOT_FILTER_GROUPS, lootFilterBases, parseLootFilterOverrides, setShown, type DisplayMode, type LootFilterGroupId, type LootFilterOverrides, type Rule } from '@jupjup/core';
import { LOOT_FILTER_TEXT as T, lootFilterScreen, type LootFilterItem } from '@jupjup/ui-core';
import { useEffect, useMemo, useState } from 'react';
import { catalog } from '../data';

const OVERRIDES_KEY = 'jupjup.lootFilter.overrides';

function loadOverrides(): LootFilterOverrides {
  try {
    return parseLootFilterOverrides(localStorage.getItem(OVERRIDES_KEY));
  } catch {
    return {}; // 저장소 사용 불가
  }
}

/** 전리품 필터 내보내기: 규칙 기본값 + 베이스별 제외·추가 → 게임에 붙여넣을 필터 */
export function LootFilterView({ mode, rules }: { mode: DisplayMode; rules: Rule[] }) {
  const [overrides, setOverrides] = useState(loadOverrides);
  const [group, setGroup] = useState<LootFilterGroupId>('magic');
  const [query, setQuery] = useState('');
  const [existingText, setExistingText] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const bases = useMemo(() => lootFilterBases(catalog, rules), [rules]);
  const screen = useMemo(
    () => lootFilterScreen(catalog, { bases, overrides, group, query, existingText, mode }),
    [bases, overrides, group, query, existingText, mode],
  );

  useEffect(() => {
    try {
      localStorage.setItem(OVERRIDES_KEY, JSON.stringify(overrides));
    } catch {
      /* 무시 */
    }
  }, [overrides]);
  // 복사한 뒤 내용이 바뀌면 "복사했습니다" 를 지운다
  useEffect(() => setMessage(null), [screen.payload]);

  const set = (items: LootFilterItem[], g: LootFilterGroupId, shown: boolean) =>
    setOverrides((o) => setShown(items.map((x) => x.base), g, shown, o));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(screen.payload);
      setMessage({ ok: true, text: `${T.copied}. ${T.howTo}` });
    } catch (e) {
      setMessage({ ok: false, text: `복사 실패: ${String(e)}` });
    }
  };

  return (
    <main className="layout">
      <section className="panel">
        <h2>{T.title}</h2>
        <p>{T.summary}</p>
        <p className="muted">{T.limit}</p>
        <div className="field">
          <label htmlFor="existing-filter">쓰던 필터 (선택)</label>
          <textarea
            id="existing-filter"
            rows={6}
            value={existingText}
            onChange={(e) => setExistingText(e.target.value)}
            placeholder="게임에서 복사한 필터를 붙여넣기"
          />
          <span className="muted">{T.keep}</span>
          {screen.existing === 'invalid' && <span className="err">{T.invalid}</span>}
          {screen.existing === 'merged' && <span className="ok">이어 쓰는 규칙: {screen.kept.join(', ') || '없음'}</span>}
        </div>
        <h3>바꾼 것 {screen.changes.length}개</h3>
        {screen.changes.length > 0 && (
          <>
            <div className="row">
              {screen.changes.map((c) => (
                <button key={`${c.group}:${c.item.base.code}`} className="chip" title="기본값으로 되돌리기" onClick={() => set([c.item], c.group, !c.item.shown)}>
                  {c.text} ✕
                </button>
              ))}
            </div>
            <button className="link" onClick={() => setOverrides({})}>{T.reset}</button>
          </>
        )}
        <p>
          <button className="primary" onClick={copy}>{T.copy}</button>
        </p>
        {message && <p className={message.ok ? 'ok' : 'err'}>{message.text}</p>}
      </section>
      <section className="panel">
        <div className="row">
          {LOOT_FILTER_GROUPS.map((g) => (
            <button key={g.id} className={g.id === group ? 'primary' : ''} aria-pressed={g.id === group} onClick={() => setGroup(g.id)}>
              {g.label}
            </button>
          ))}
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={T.search} aria-label="베이스 검색" />
        </div>
        {screen.sections.length === 0 && <p className="muted">맞는 베이스가 없습니다.</p>}
        {screen.sections.map((s) => (
          <div key={s.title}>
            <h3>
              {s.title} {s.items.filter((x) => x.shown).length}/{s.items.length} {T.shown}
              <button className="link" onClick={() => set(s.items, group, true)}>{T.showAll}</button>
              <button className="link" onClick={() => set(s.items, group, false)}>{T.hideAll}</button>
            </h3>
            <div className="row">
              {s.items.map((x) => (
                <label key={x.base.code} className={`filter-item${x.shown ? ' on' : ''}${x.changed ? ' changed' : ''}`} title={x.reason}>
                  <input type="checkbox" checked={x.shown} onChange={(e) => set([x], group, e.target.checked)} />
                  {x.name}
                </label>
              ))}
            </div>
          </div>
        ))}
      </section>
    </main>
  );
}
