import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { formatRulesJson, groupRulesByFile, parseRules, type NotValuableEntry, type Rule, type RuleStore, type TypeNote } from '@jupjup/core';

/** Raycast(Node) 용 RuleStore: <저장소>/packages/rules/<등급>/<부위>.json */
export function nodeRuleStore(repoPath: string): RuleStore {
  const dir = join(repoPath, 'packages', 'rules');
  return {
    async load() {
      const out: Rule[] = [];
      const errors: string[] = [];
      for (const q of (await readdir(dir, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
        for (const f of (await readdir(join(dir, q))).filter((n) => n.endsWith('.json')).sort()) {
          const parsed = parseRules(JSON.parse(await readFile(join(dir, q, f), 'utf8')));
          if (parsed.ok) out.push(...parsed.rules);
          else errors.push(...parsed.errors.map((e) => `${q}/${f} ${e}`));
        }
      }
      if (errors.length) throw new Error(`규칙 파일 오류:\n${errors.slice(0, 5).join('\n')}`);
      return out;
    },
    async save(rules) {
      for (const [file, list] of groupRulesByFile(rules)) {
        await writeFile(join(dir, file), formatRulesJson(list));
      }
    },
  };
}

/** 공통 설명(notes.json)·값어치 없음(not-valuable.json) */
export async function loadSideFiles(repoPath: string): Promise<{ notes: TypeNote[]; notValuable: NotValuableEntry[] }> {
  const dir = join(repoPath, 'packages', 'rules');
  const read = async <T>(f: string): Promise<T[]> => {
    try {
      return JSON.parse(await readFile(join(dir, f), 'utf8')) as T[];
    } catch {
      return [];
    }
  };
  return { notes: await read<TypeNote>('notes.json'), notValuable: await read<NotValuableEntry>('not-valuable.json') };
}
