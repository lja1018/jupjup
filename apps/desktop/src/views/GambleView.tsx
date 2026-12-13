import type { DisplayMode } from '@jupjup/core';
import { GAMBLE_TEXT as T, gambleScreen } from '@jupjup/ui-core';
import { useMemo } from 'react';
import { catalog } from '../data';
import { QualityBadge } from './ResultCards';

/** 도박 정보 (내용은 모두 ui-core gambleScreen) */
export function GambleView({ mode }: { mode: DisplayMode }) {
  const screen = useMemo(() => gambleScreen(catalog, mode), [mode]);

  return (
    <main className="layout">
      <section className="panel">
        <h2>{T.items}</h2>
        {screen.items.map((x) => (
          <div key={x.key} className="card">
            <b>{x.title}</b> {x.note && <span className="muted">{x.note}</span>}
            {x.info.length > 0 && (
              <ul className="opts">
                {x.info.map((r) => (
                  <li key={r.text}>
                    {r.text}: <b>{r.value}</b>
                    <ul>
                      {r.children?.map((c) => (
                        <li key={c.text}>
                          {c.text}: {c.struck ? <s className="muted">{c.value}</s> : <b>{c.value}</b>}
                          {c.aside && <span className="hint"> {c.aside}</span>}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </section>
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
    </main>
  );
}
