import type { DisplayMode } from '@jupjup/core';
import { BASE_TIER_LABEL, GAMBLE_TEXT as T, gambleScreen } from '@jupjup/ui-core';
import { Fragment, useMemo, useState } from 'react';
import { catalog } from '../data';
import { QualityBadge } from './ResultCards';

/** 도박 정보 (내용은 모두 ui-core gambleScreen) */
export function GambleView({ mode }: { mode: DisplayMode }) {
  const [query, setQuery] = useState('');
  const screen = useMemo(() => gambleScreen(catalog, { query, mode }), [query, mode]);

  return (
    <main className="layout">
      <section className="panel">
        <div className="field">
          <label htmlFor="gamble-query">검색</label>
          <input id="gamble-query" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={T.placeholder} autoFocus />
        </div>
        {screen.info.map((s) => (
          <Fragment key={s.key}>
            <h3>{s.title}</h3>
            {s.rows.map((r) => (
              <div key={r.text} className="row">
                {r.tone?.startsWith('quality.') ? <QualityBadge quality={r.tone.slice('quality.'.length)} text={r.text} /> : <span>{r.text}</span>}
                <b>{r.value}</b>
                {r.aside && <span className="hint">{r.aside}</span>}
              </div>
            ))}
          </Fragment>
        ))}
        <p className="hint">{screen.caution}</p>
      </section>
      <section className="panel">
        <h2>
          {T.base} <span className="muted">{screen.count}</span>
        </h2>
        {screen.empty ? (
          <p className="muted">
            {screen.empty.title}
            {screen.empty.description && <><br />{screen.empty.description}</>}
          </p>
        ) : (
          <table className="affixes gamble">
            <thead>
              <tr>
                <th>{T.base}</th>
                <th>{BASE_TIER_LABEL.normal}</th>
                <th>{BASE_TIER_LABEL.exceptional}</th>
                <th>{BASE_TIER_LABEL.elite}</th>
              </tr>
            </thead>
            {screen.groups.map((g) => (
              <tbody key={g.key}>
                <tr>
                  <th colSpan={4} scope="rowgroup">{g.title}</th>
                </tr>
                {g.items.map((x) => (
                  <tr key={x.key}>
                    <td>{x.title}</td>
                    {x.results.length === 0 && <td colSpan={3} className="muted">{T.noTier}</td>}
                    {x.results.map((r) => (
                      <td key={r.tier} className={r.possible ? undefined : 'muted'} title={`${r.name} — qlvl ${r.baseLevel}`}>
                        {r.tier !== 'normal' && <>{r.name} </>}
                        <span className="num">{r.chance}</span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        )}
      </section>
    </main>
  );
}
