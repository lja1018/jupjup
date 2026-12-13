import type { DisplayMode } from '@jupjup/core';
import { FCR_TEXT as T, fcrScreen } from '@jupjup/ui-core';

/** 광패(직업별 필요 패캐) 정보 */
export function FcrView({ mode }: { mode: DisplayMode }) {
  const screen = fcrScreen(mode);
  return (
    <main className="fcr-info">
      <section className="panel">
        <h2>{screen.title}</h2>
        <p className="muted">{screen.description}</p>
        <table>
          <thead>
            <tr>
              <th>{T.classHeader}</th>
              <th>{T.valueHeader}</th>
              <th>{T.noteHeader}</th>
            </tr>
          </thead>
          <tbody>
            {screen.rows.map((r) => (
              <tr key={r.key}>
                <td className="name">
                  {r.title}
                  {r.fullName && <small>{r.fullName}</small>}
                </td>
                <td className="value">{r.value}</td>
                <td>{r.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
