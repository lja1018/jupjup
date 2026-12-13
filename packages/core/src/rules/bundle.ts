import type { NotValuableEntry } from './not-valuable';
import type { TypeNote } from './notes';
import type { Rule, RuleStore } from './rule';
import { parseRules } from './schema';

/** 규칙 파일 묶음: packages/rules 기준 상대 경로 ("magic/dagger.json") → JSON 내용 */
export type RuleFiles = Record<string, unknown>;

/** 릴리스 빌드에 넣는 packages/rules 전체 (규칙 + 부속 파일) */
export interface RuleBundle {
  rules: RuleFiles;
  /** notes.json */
  notes: TypeNote[];
  /** not-valuable.json */
  notValuable: NotValuableEntry[];
}

/** 규칙 파일들 → 규칙 목록 (경로 순). 형태가 틀린 파일이 있으면 어느 파일인지 적어 던진다 */
export function parseRuleFiles(files: RuleFiles): Rule[] {
  const out: Rule[] = [];
  const errors: string[] = [];
  for (const path of Object.keys(files).sort()) {
    const parsed = parseRules(files[path]);
    if (parsed.ok) out.push(...parsed.rules);
    else errors.push(...parsed.errors.map((e) => `${path} ${e}`));
  }
  if (errors.length) throw new Error(`규칙 파일 오류:\n${errors.slice(0, 5).join('\n')}`);
  return out;
}

/** 번들된 규칙 (읽기 전용 — save 없음). load 는 실제로 쓸 때만 부른다 */
export function bundledRuleStore(load: () => Promise<RuleFiles>): RuleStore {
  return { load: async () => parseRuleFiles(await load()) };
}
