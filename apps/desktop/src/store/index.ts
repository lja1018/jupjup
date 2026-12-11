import type { RuleStore } from '@jupjup/core';
import { devRuleStore } from './devRuleStore';
import { tauriRuleStore } from './tauriRuleStore';

declare const __JUPJUP_RULES_DIR__: string;

/** Tauri 창 안이면 Rust 파일 입출력, 브라우저(pnpm dev)면 Vite 개발 서버 미들웨어 */
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/** 규칙 폴더: 빌드 시점의 저장소 경로 (vite.config.ts 의 define) */
export const RULES_DIR = __JUPJUP_RULES_DIR__;

export const ruleStore: RuleStore = isTauri ? tauriRuleStore(RULES_DIR) : devRuleStore;
