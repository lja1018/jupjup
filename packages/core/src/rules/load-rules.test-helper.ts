// 테스트 전용: packages/rules/<등급>/<부위>.json 전부 읽기 (vite 의 import.meta.glob)
import { expandRules } from './expand';
import type { Rule } from './rule';

declare global {
  interface ImportMeta {
    glob<T>(pattern: string, options: { eager: true; import: 'default'; query?: string }): Record<string, T>;
  }
}

const files = import.meta.glob<Rule[]>('../../../rules/*/*.json', { eager: true, import: 'default' });

export const ruleFileContents: Record<string, Rule[]> = Object.fromEntries(
  Object.entries(files).map(([p, rules]) => [p.replace('../../../rules/', ''), rules]),
);
/** 파일에 저장된 그대로 (필수 + 추가 옵션 묶음) */
export const storedRules: Rule[] = Object.keys(files).sort().flatMap((k) => files[k]!);
/** 판정용으로 펼친 조합 (id: 규칙 id 또는 규칙 id~묶음.옵션) */
export const userRules: Rule[] = expandRules(storedRules);

const raw = import.meta.glob<string>('../../../rules/*/*.json', { eager: true, import: 'default', query: '?raw' });
/** 파일 원문 (모양 검사용) */
export const ruleFileTexts: Record<string, string> = Object.fromEntries(
  Object.entries(raw).map(([p, text]) => [p.replace('../../../rules/', ''), text]),
);
