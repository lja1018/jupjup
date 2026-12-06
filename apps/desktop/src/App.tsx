import { displayText, type DisplayMode, type Rule } from '@jupjup/core';
import { useEffect, useState } from 'react';
import { devRuleStore } from './store/devRuleStore';

const sample = { ko: '할리퀸 크레스트', en: 'Harlequin Crest' };

export function App() {
  const [mode, setMode] = useState<DisplayMode>('both');
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    devRuleStore.load().then(setRules, (e) => setError(String(e)));
  }, []);

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: 24 }}>
      <h1>줍줍</h1>
      <label>
        표시 방식{' '}
        <select value={mode} onChange={(e) => setMode(e.target.value as DisplayMode)}>
          <option value="ko">한글</option>
          <option value="both">한글 (English)</option>
          <option value="en">English</option>
        </select>
      </label>
      <p>예시: {displayText(sample, mode)}</p>
      <p>
        규칙:{' '}
        {error ? `오류 - ${error}` : rules === null ? '불러오는 중…' : `${rules.length}개`}
      </p>
    </main>
  );
}
