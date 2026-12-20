import type { DisplayMode } from '@jupjup/core';
import { GAMBLE_TEXT as T, gambleScreen } from '@jupjup/ui-core';
import { useMemo } from 'react';
import { catalog } from '../data';
import { QualityBadge } from './QualityBadge';

/** 도박 정보 (내용은 모두 ui-core gambleScreen) */
export function GambleView({ mode }: { mode: DisplayMode }) {
  const screen = useMemo(() => gambleScreen(catalog, mode), [mode]);

  return (
    <main className="gamble">
      <section className="panel">
        <h2>{T.items}</h2>
        <div className="cards">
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
                            {c.text}: {c.tone === 'muted' ? <span className="muted">{c.value}</span> : <b>{c.value}</b>}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </section>
      <footer>
        <span className="muted">{T.quality}</span>
        {screen.quality.map((r) => (
          <span key={r.text} title={r.aside}>
            <QualityBadge quality={r.tone!.slice('quality.'.length)} text={r.text} /> <b>{r.value}</b>
          </span>
        ))}
      </footer>
    </main>
  );
}
