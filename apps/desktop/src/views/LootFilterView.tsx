import type { Rule } from '@jupjup/core';
import { LOOT_FILTER_TEXT as T, lootFilterScreen } from '@jupjup/ui-core';
import { useMemo, useState } from 'react';
import { catalog } from '../data';

/** 전리품 필터 내보내기: 규칙 → 게임에 붙여넣을 필터 */
export function LootFilterView({ rules }: { rules: Rule[] }) {
  const [existingText, setExistingText] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const screen = useMemo(() => lootFilterScreen(catalog, { rules, existingText }), [rules, existingText]);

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
            rows={8}
            value={existingText}
            onChange={(e) => {
              setExistingText(e.target.value);
              setMessage(null);
            }}
            placeholder="게임에서 복사한 필터를 붙여넣기"
          />
          <span className="muted">{T.keep}</span>
          {screen.existing === 'invalid' && <span className="err">{T.invalid}</span>}
          {screen.existing === 'merged' && <span className="ok">이어 쓰는 규칙: {screen.kept.join(', ') || '없음'}</span>}
        </div>
        <button className="primary" onClick={copy}>{T.copy}</button>
        {message && <p className={message.ok ? 'ok' : 'err'}>{message.text}</p>}
      </section>
      <section className="panel">
        <h2>숨기는 장비</h2>
        {screen.hidden.map((r) => (
          <details key={r.text} className="card">
            <summary>
              {r.text} <span className="muted">{r.value}</span>
            </summary>
            {r.full && <p>{r.full}</p>}
          </details>
        ))}
      </section>
    </main>
  );
}
