import type { DisplayMode, Rule } from '@jupjup/core';
import { LANGUAGE_OPTIONS, LANGUAGE_SETTING, parseDisplayMode } from '@jupjup/ui-core';
import { useCallback, useEffect, useState } from 'react';
import { catalog } from './data';
import { HoldLanguageButton } from './HoldLanguageButton';
import { ruleStore } from './store';
import { AppraiseView, type RuleDraft } from './views/AppraiseView';
import { LootFilterView } from './views/LootFilterView';
import { RuleEditor } from './views/RuleEditor';

type Tab = 'appraise' | 'rules' | 'filter';

const MODE_KEY = 'jupjup.displayMode';

function loadMode(): DisplayMode {
  try {
    return parseDisplayMode(localStorage.getItem(MODE_KEY), 'both');
  } catch {
    /* 저장소 사용 불가 */
  }
  return 'both';
}

export function App() {
  const [baseMode, setBaseMode] = useState<DisplayMode>(loadMode);
  /** 언어 전환 버튼을 누르고 있는 동안의 반대 언어 */
  const [heldMode, setHeldMode] = useState<DisplayMode | null>(null);
  const mode = heldMode ?? baseMode;
  const [tab, setTab] = useState<Tab>('appraise');
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<RuleDraft | null>(null);

  useEffect(() => {
    ruleStore.load().then(setRules, (e) => setError(String(e)));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(MODE_KEY, baseMode);
    } catch {
      /* 무시 */
    }
  }, [baseMode]);

  const save = useCallback(async (next: Rule[]) => {
    await ruleStore.save(next);
    setRules(next);
  }, []);

  const createRule = useCallback((d: RuleDraft) => {
    setDraft(d);
    setTab('rules');
  }, []);
  const consumeDraft = useCallback(() => setDraft(null), []);

  return (
    <>
      <header className="top">
        <h1>줍줍</h1>
        <nav>
          <button className={tab === 'appraise' ? 'active' : ''} onClick={() => setTab('appraise')}>감정</button>
          <button className={tab === 'rules' ? 'active' : ''} onClick={() => setTab('rules')}>
            규칙 편집{rules ? ` (${rules.length})` : ''}
          </button>
          <button className={tab === 'filter' ? 'active' : ''} onClick={() => setTab('filter')}>전리품 필터</button>
        </nav>
        <span className="spacer" />
        <span className="meta">데이터 {catalog.patch}</span>
        <HoldLanguageButton mode={baseMode} onHold={setHeldMode} />
        <label className="language">
          <span className="meta">{LANGUAGE_SETTING}</span>
          <select value={baseMode} onChange={(e) => setBaseMode(parseDisplayMode(e.target.value, baseMode))}>
            {LANGUAGE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.title}</option>
            ))}
          </select>
        </label>
      </header>
      {error && <p className="err" style={{ padding: '0 20px' }}>규칙 불러오기 실패: {error}</p>}
      {rules === null ? (
        !error && <p className="muted" style={{ padding: '0 20px' }}>불러오는 중…</p>
      ) : tab === 'appraise' ? (
        <AppraiseView mode={mode} rules={rules} onCreateRule={createRule} />
      ) : tab === 'filter' ? (
        <LootFilterView mode={mode} rules={rules} />
      ) : (
        <RuleEditor mode={mode} rules={rules} draft={draft} onDraftConsumed={consumeDraft} onSave={save} />
      )}
    </>
  );
}
