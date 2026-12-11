import { formatRulesJson, groupRulesByFile, parseRules, type Rule, type RuleStore } from '@jupjup/core';
import { invoke } from '@tauri-apps/api/core';

interface RuleFile {
  path: string;
  content: string;
}

/**
 * Tauri 데스크톱 규칙 저장소: 규칙 폴더(<저장소>/packages/rules)를 Rust 명령으로 읽고 쓴다.
 * 파싱·검증은 core, 파일 입출력만 Rust (src-tauri/src/lib.rs).
 */
export function tauriRuleStore(dir: string): RuleStore {
  return {
    async load() {
      const files = await invoke<RuleFile[]>('read_rule_files', { dir });
      const out: Rule[] = [];
      const errors: string[] = [];
      for (const f of files) {
        const parsed = parseRules(JSON.parse(f.content));
        if (parsed.ok) out.push(...parsed.rules);
        else errors.push(...parsed.errors.map((e) => `${f.path} ${e}`));
      }
      if (errors.length) throw new Error(`규칙 파일 오류:\n${errors.slice(0, 5).join('\n')}`);
      return out;
    },
    async save(rules) {
      const parsed = parseRules(rules);
      if (!parsed.ok) throw new Error(`규칙 저장 실패:\n${parsed.errors.slice(0, 5).join('\n')}`);
      const files: RuleFile[] = [...groupRulesByFile(parsed.rules)].map(([path, list]) => ({
        path,
        content: formatRulesJson(list),
      }));
      await invoke('write_rule_files', { dir, files });
    },
  };
}
