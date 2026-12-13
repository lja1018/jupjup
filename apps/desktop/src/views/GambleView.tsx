import type { DisplayMode } from '@jupjup/core';
import { GAMBLE_TEXT as T, gambleScreen } from '@jupjup/ui-core';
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
        <h2>{T.quality}</h2>
        {screen.quality.map((r) => (
          <div key={r.text} className="row">
            <QualityBadge quality={r.tone!.slice('quality.'.length)} text={r.text} />
            <b>{r.value}</b>
            {r.aside && <span className="hint">{r.aside}</span>}
          </div>
        ))}
      </section>
      <section className="panel">
        <h2>
          {T.bases} <span className="muted">{screen.count}</span>
        </h2>
        <div className="field">
          <input aria-label="베이스 검색" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={T.placeholder} autoFocus />
        </div>
        {screen.empty && <p className="muted">{screen.empty.title}</p>}
        {screen.groups.map((g) => (
          <Fragment key={g.key}>
            <h3>{g.title}</h3>
            <div>{g.items.map((x) => x.title).join(' · ')}</div>
          </Fragment>
        ))}
      </section>
    </main>
  );
}
