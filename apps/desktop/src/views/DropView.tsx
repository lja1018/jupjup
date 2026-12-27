import type { DisplayMode } from '@jupjup/core';
import { DROP_TEXT as T, dropScreen, INITIAL_DROP_STATE, rollState, type DropState } from '@jupjup/ui-core';
import { useMemo, useRef, useState } from 'react';
import { Copyable } from '../Copyable';
import { catalog } from '../data';
import { useArrowFocus } from '../keyboard';

const newSeed = () => Math.floor(Math.random() * 2 ** 32);

/** 드롭 시뮬레이터 (흐름·문구는 모두 ui-core dropScreen) */
export function DropView({ mode }: { mode: DisplayMode }) {
  const [state, setState] = useState<DropState>(INITIAL_DROP_STATE);
  const screen = useMemo(() => dropScreen(catalog, state, mode), [state, mode]);
  const root = useRef<HTMLElement>(null);
  useArrowFocus(root);

  return (
    <main ref={root} className="drop-sim">
      <section className="panel">
        <div className="toolbar">
          {screen.back && <button onClick={() => setState(screen.back!.next)}>← {screen.back.title}</button>}
          <h2 style={{ margin: 0 }}>{screen.title}</h2>
          {screen.summary && <span className="muted">{screen.summary}</span>}
        </div>
        <div className="field">
          <label htmlFor="drop-input">{screen.input.label}</label>
          {/* key: 단계가 바뀌면 새 입력 칸으로 포커스 */}
          <input
            key={screen.key}
            id="drop-input"
            autoFocus
            autoComplete="off"
            inputMode={screen.input.numeric ? 'numeric' : 'text'}
            placeholder={screen.input.placeholder}
            value={state.input}
            onChange={(e) => setState({ ...state, input: e.target.value })}
          />
        </div>
        {screen.choices.map((c) => (
          <div key={c.id} className="field choices">
            <label>{c.title}</label>
            <div className="row">
              {c.options.map((o) => (
                <button key={o.id} className={o.selected ? 'active' : ''} aria-pressed={o.selected} onClick={() => setState(o.next)}>
                  {o.title}
                </button>
              ))}
            </div>
          </div>
        ))}
        {screen.rolls.length > 0 && (
          <div className="field">
            <label>{state.step === 'result' ? `다시 ${T.roll}` : T.roll}</label>
            <div className="row">
              {screen.rolls.map((r) => (
                <button key={r.kills} onClick={() => setState(rollState(state, r.kills, newSeed()))}>{r.title}</button>
              ))}
            </div>
          </div>
        )}
        {screen.error && <p className="err">{screen.error}</p>}
        {screen.empty && (
          <p className="muted">
            {screen.empty.title}
            {screen.empty.description && <><br />{screen.empty.description}</>}
          </p>
        )}
        {screen.groups.map((g) => (
          <div key={g.key}>
            <h3>{g.title}</h3>
            {state.step === 'monster' ? (
              <div className="monsters">
                {g.items.map((x) => (
                  <button key={x.key} onClick={() => x.next && setState(x.next)}>
                    {x.title}
                    <small>{x.subtitle}</small>
                  </button>
                ))}
              </div>
            ) : (
              <table>
                <tbody>
                  {g.items.map((x) => (
                    <tr key={x.key}>
                      <td>
                        {x.copy ? <Copyable text={x.copy}>{x.title}</Copyable> : x.title} <span className="muted">{x.subtitle}</span>
                      </td>
                      <td className="num"><b>{x.count}</b></td>
                      <td className="num muted">{x.odds}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ))}
      </section>
    </main>
  );
}
