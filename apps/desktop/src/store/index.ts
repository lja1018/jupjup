import { bundledRuleStore, type RuleStore } from '@jupjup/core';
import { devRuleStore } from './devRuleStore';

/**
 * 개발(pnpm dev·dev:tauri — 창도 개발 서버 화면을 띄운다): 저장소의 규칙을 Vite 개발 서버로 읽고 쓴다.
 * 빌드한 앱: 빌드 당시 규칙을 번들해 읽기만 한다
 */
export const ruleStore: RuleStore = import.meta.env.DEV ? devRuleStore : bundledRuleStore(async () => (await import('./bundledRules')).RULE_FILES);
