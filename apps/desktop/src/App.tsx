import type { DisplayMode, Rule } from '@jupjup/core';
import { FCR_TEXT } from '@jupjup/ui-core';
import { useCallback, useEffect, useState } from 'react';
import { catalog } from './data';
import { ruleStore } from './store';
import { AppraiseView, type RuleDraft } from './views/AppraiseView';
import { FcrView } from './views/FcrView';
import { GambleView } from './views/GambleView';
import { LootFilterView } from './views/LootFilterView';
import { RuleEditor } from './views/RuleEditor';

type Tab = 'appraise' | 'rules' | 'filter' | 'gamble' | 'fcr';

const MODE_KEY = 'jupjup.displayMode';

function loadMode(): DisplayMode {
  try {
    const v = localStorage.getItem(MODE_KEY);
    if (v === 'ko' || v === 'both' || v === 'en') return v;
  } catch {
    /* 저장소 사용 불가 */
  }
  return 'both';
}

export function App() {
  const [mode, setMode] = useState<DisplayMode>(loadMode);
  const [tab, setTab] = useState<Tab>('appraise');
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<RuleDraft | null>(null);

  useEffect(() => {
    ruleStore.load().then(setRules, (e) => setError(String(e)));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      /* 무시 */
    }
  }, [mode]);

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
          <button className={tab === 'gamble' ? 'active' : ''} onClick={() => setTab('gamble')}>도박</button>
          <button className={tab === 'fcr' ? 'active' : ''} onClick={() => setTab('fcr')}>{FCR_TEXT.title}</button>
        </nav>
        <span className="spacer" />
        <span className="meta">데이터 {catalog.patch}</span>
        <select value={mode} onChange={(e) => setMode(e.target.value as DisplayMode)} title="표시 언어">
          <option value="ko">한글</option>
          <option value="both">한글 (English)</option>
          <option value="en">English</option>
        </select>
      </header>
      {error && <p className="err" style={{ padding: '0 20px' }}>규칙 불러오기 실패: {error}</p>}
      {rules === null ? (
        !error && <p className="muted" style={{ padding: '0 20px' }}>불러오는 중…</p>
      ) : tab === 'appraise' ? (
        <AppraiseView mode={mode} rules={rules} onCreateRule={createRule} />
      ) : tab === 'filter' ? (
        <LootFilterView mode={mode} rules={rules} />
      ) : tab === 'gamble' ? (
        <GambleView mode={mode} />
      ) : tab === 'fcr' ? (
        <FcrView mode={mode} />
      ) : (
        <RuleEditor mode={mode} rules={rules} draft={draft} onDraftConsumed={consumeDraft} onSave={save} />
      )}
    </>
  );
}
