import { eachLootFilterBase, type DisplayMode, type LootFilterBase, type Rule } from '@jupjup/core';
import { LOOT_FILTER_TEXT as T, lootFilterScreen, parseLootFilterState, serializeLootFilterState, type LootFilterOption, type LootFilterState } from '@jupjup/ui-core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { catalog } from '../data';
import { useArrowFocus } from '../keyboard';

const STATE_KEY = 'jupjup.lootFilter.state';

function loadState(): LootFilterState {
  try {
    return parseLootFilterState(localStorage.getItem(STATE_KEY));
  } catch {
    return parseLootFilterState(null); // 저장소 사용 불가
  }
}

/** 전리품 필터 만들기 (질문 하나씩 — 흐름은 ui-core lootFilterScreen) */
export function LootFilterView({ mode, rules }: { mode: DisplayMode; rules: Rule[] }) {
  const [bases, setBases] = useState<LootFilterBase[]>();
  const [loaded, setLoaded] = useState(0);
  const [state, setState] = useState(loadState);
  const [existingText, setExistingText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const root = useRef<HTMLElement>(null);
  useArrowFocus(root);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setBases(undefined);
      const work = eachLootFilterBase(catalog, rules);
      let r = work.next();
      for (; !r.done; r = work.next()) {
        if (r.value.done % 25 !== 0) continue;
        setLoaded(r.value.done / r.value.total);
        await new Promise((resolve) => setTimeout(resolve)); // 진행률을 그릴 틈
        if (cancelled) return;
      }
      setBases(r.value);
    })();
    return () => {
      cancelled = true;
    };
  }, [rules]);

  const screen = useMemo(() => (bases ? lootFilterScreen(catalog, { bases, state, existingText, mode }) : undefined), [bases, state, existingText, mode]);

  const choose = async (o: LootFilterOption) => {
    setError(null);
    if (o.copy !== undefined) {
      try {
        await navigator.clipboard.writeText(o.copy);
      } catch (e) {
        setError(`복사 실패: ${String(e)}`);
        return;
      }
    }
    setState(o.next);
    try {
      localStorage.setItem(STATE_KEY, serializeLootFilterState(o.next));
    } catch {
      /* 무시 */
    }
  };

  if (!screen) {
    return (
      <main className="filter-wizard">
        <section className="panel" role="status">
          <p>{T.loading}…</p>
          <progress value={loaded} max={1} aria-label={T.loading} />
        </section>
      </main>
    );
  }

  return (
    <main ref={root} className="filter-wizard">
      <section className="panel">
        {screen.progress && (
          <p className="muted">
            {screen.progress.current} / {screen.progress.total} <progress value={screen.progress.current} max={screen.progress.total} aria-label="진행" />
          </p>
        )}
        <h2>{screen.title}</h2>
        {screen.description && <p className="muted">{screen.description}</p>}
        <div className="answers">
          {screen.options.map((o, i) => (
            <button key={o.id} className={i === 0 ? 'primary' : ''} onClick={() => choose(o)}>
              {o.title}
              {o.selected && ' ✓'}
              {o.subtitle && <small>{o.subtitle}</small>}
            </button>
          ))}
        </div>
        {screen.picks.length > 0 && (
          <div className="row">
            {screen.picks.map((p) => (
              <label key={p.id} className={`filter-item${p.shown ? ' on' : ''}`} title={p.subtitle}>
                <input type="checkbox" checked={p.shown} onChange={() => choose(p)} />
                {p.title}
              </label>
            ))}
          </div>
        )}
        {error && <p className="err">{error}</p>}
        {screen.controls.length > 0 && (
          <div className="row controls">
            {screen.controls.map((o) => (
              <button key={o.id} title={o.subtitle} onClick={() => choose(o)}>
                {o.title}
              </button>
            ))}
          </div>
        )}
      </section>
      <details className="panel">
        <summary className={screen.existing.state === 'merged' ? 'ok' : 'muted'}>{screen.existing.text}</summary>
        <div className="field">
          <label htmlFor="existing-filter">쓰던 필터</label>
          <textarea id="existing-filter" rows={6} value={existingText} onChange={(e) => setExistingText(e.target.value)} placeholder="게임에서 복사한 필터를 붙여넣기" />
          {screen.existing.state === 'invalid' && <span className="err">전리품 필터 글자가 아닙니다.</span>}
        </div>
      </details>
    </main>
  );
}
