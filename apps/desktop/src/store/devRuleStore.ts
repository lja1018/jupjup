import type { Rule, RuleStore } from '@jupjup/core';

/** 개발 서버(dev-rule-store 플러그인)를 통한 규칙 저장소 */
export const devRuleStore: RuleStore = {
  async load() {
    const res = await fetch('/__jupjup/rules');
    if (!res.ok) throw new Error(`규칙 로드 실패: ${res.status}`);
    return (await res.json()) as Rule[];
  },
  async save(rules) {
    const res = await fetch('/__jupjup/rules', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rules),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`규칙 저장 실패 (${res.status}): ${body}`);
    }
  },
};
