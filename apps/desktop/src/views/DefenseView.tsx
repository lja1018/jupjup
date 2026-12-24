import type { DisplayMode } from '@jupjup/core';
import { DEFENSE_TEXT as T, defenseScreen, INITIAL_DEFENSE_STATE, type DefenseItem, type DefenseState } from '@jupjup/ui-core';
import { useMemo, useRef, useState } from 'react';
import { Copyable } from '../Copyable';
import { catalog } from '../data';
import { useArrowFocus } from '../keyboard';

/** 방어력 계산기 (흐름·문구는 모두 ui-core defenseScreen) */
export function DefenseView({ mode }: { mode: DisplayMode }) {
  const [state, setState] = useState<DefenseState>(INITIAL_DEFENSE_STATE);
  const screen = useMemo(() => defenseScreen(catalog, state, mode), [state, mode]);
  const root = useRef<HTMLElement>(null);
  useArrowFocus(root);

  const card = (x: DefenseItem) => (
    <div key={x.key} className={`card${state.step === 'calc' ? ' result' : ''}`}>
      <div className="head">
        <b>{state.step === 'calc' ? x.title : <Copyable text={x.copy}>{x.title}</Copyable>}</b>
        {x.subtitle && <span className="muted">{x.subtitle}</span>}
        {x.value && <span className="value">{x.value}</span>}
        {x.next && <button onClick={() => setState(x.next!)}>{x.next.step === 'calc' ? T.calculate : T.pickBase}</button>}
      </div>
      {x.rows.length > 0 && (
        <table>
          <tbody>
            {x.rows.map((r) => (
              <tr key={r.text} className={r.tone === 'muted' ? 'muted' : undefined}>
                <td>{r.text}</td>
                <td className="num">{r.value}</td>
                <td className="muted">{r.aside}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );

  return (
    <main ref={root} className="defense-calc">
      <section className="panel">
        <div className="toolbar">
          {screen.back && <button onClick={() => setState(screen.back!.next)}>← {screen.back.title}</button>}
          <h2 style={{ margin: 0 }}>{screen.title}</h2>
        </div>
        <div className="field">
          <label htmlFor="defense-input">{screen.input.label}</label>
          {/* key: 단계가 바뀌면 새 입력 칸으로 포커스 */}
          <input
            key={screen.key}
            id="defense-input"
            autoFocus
            autoComplete="off"
            inputMode={screen.input.numeric ? 'numeric' : 'text'}
            disabled={screen.input.disabled}
            placeholder={screen.input.placeholder}
            value={screen.input.disabled ? '' : state.input}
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
            {g.items.map(card)}
          </div>
        ))}
      </section>
    </main>
  );
}
