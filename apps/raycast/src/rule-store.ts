import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { bundledRuleStore, formatRulesJson, groupRulesByFile, parseRuleFiles, type NotValuableEntry, type RuleFiles, type RuleStore, type TypeNote } from '@jupjup/core';
import { REPO_PATH, RULE_BUNDLE } from './build.generated';

const rulesDir = (repoPath: string) => join(repoPath, 'packages', 'rules');

/** 개발용 RuleStore: <저장소>/packages/rules/<등급>/<부위>.json 을 직접 읽고 쓴다 */
function nodeRuleStore(repoPath: string): RuleStore {
  const dir = rulesDir(repoPath);
  return {
    async load() {
      const files: RuleFiles = {};
      for (const q of (await readdir(dir, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name)) {
        for (const f of (await readdir(join(dir, q))).filter((n) => n.endsWith('.json'))) {
          files[`${q}/${f}`] = JSON.parse(await readFile(join(dir, q, f), 'utf8'));
        }
      }
      return parseRuleFiles(files);
    },
    async save(rules) {
      for (const [file, list] of groupRulesByFile(rules)) {
        await writeFile(join(dir, file), formatRulesJson(list));
      }
    },
  };
}

/** 개발(ray develop) = dev 를 띄운 워크트리의 규칙, 릴리스 빌드 = 번들된 규칙 (읽기 전용) */
export const ruleStore: RuleStore = REPO_PATH ? nodeRuleStore(REPO_PATH) : bundledRuleStore(async () => RULE_BUNDLE!.rules);

/** 공통 설명(notes.json)·값어치 없음(not-valuable.json) */
export async function loadSideFiles(): Promise<{ notes: TypeNote[]; notValuable: NotValuableEntry[] }> {
  if (!REPO_PATH) return { notes: RULE_BUNDLE!.notes, notValuable: RULE_BUNDLE!.notValuable };
  const dir = rulesDir(REPO_PATH);
  const read = async <T>(f: string): Promise<T[]> => {
    try {
      return JSON.parse(await readFile(join(dir, f), 'utf8')) as T[];
    } catch {
      return [];
    }
  };
  return { notes: await read<TypeNote>('notes.json'), notValuable: await read<NotValuableEntry>('not-valuable.json') };
}
