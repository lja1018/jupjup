import type { DisplayMode, Rule } from '@jupjup/core';
import { FCR_TEXT, GAMBLE_TEXT, LOOT_FILTER_TEXT } from '@jupjup/ui-core';
import { useCallback, useEffect, useState } from 'react';
import { catalog } from './data';
import { ruleStore } from './store';
import { AppraiseView, type RuleDraft } from './views/AppraiseView';
import { FcrView } from './views/FcrView';
import { GambleView } from './views/GambleView';
import { LootFilterView } from './views/LootFilterView';
import { RuleEditor } from './views/RuleEditor';

/** 탭 순서 = 단축키 번호 (⌘1~, Windows Ctrl+1~) */
const TABS = [
  { id: 'appraise', title: '감정' },
  { id: 'rules', title: '규칙 편집' },
  { id: 'filter', title: LOOT_FILTER_TEXT.title },
  { id: 'gamble', title: GAMBLE_TEXT.title },
  { id: 'fcr', title: FCR_TEXT.title },
] as const;
type Tab = (typeof TABS)[number]['id'];

const IS_MAC = /Mac/.test(navigator.userAgent);
const MOD_LABEL = IS_MAC ? '⌘' : 'Ctrl+';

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = IS_MAC ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
      if (!mod || e.shiftKey || e.altKey) return;
      // 한글 입력 중에도 되게 글자(key)가 아닌 자판 위치(code)로 본다
      const target = TABS[Number(/^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]) - 1];
      if (!target) return;
      e.preventDefault();
      setTab(target.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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
          {TABS.map((x, i) => (
            <button key={x.id} className={tab === x.id ? 'active' : ''} title={`${MOD_LABEL}${i + 1}`} onClick={() => setTab(x.id)}>
              {x.title}
              {x.id === 'rules' && rules ? ` (${rules.length})` : ''}
            </button>
          ))}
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
