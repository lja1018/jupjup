import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
// Vite 설정은 Node 가 직접 읽으므로, 상대 값 import 가 없는 모듈만 가져온다
import { groupRulesByFile } from '@jupjup/core/rules/files';
import { formatRulesJson } from '@jupjup/core/rules/json-format';
import { parseRules } from '@jupjup/core/rules/schema';
import type { Plugin } from 'vite';

const RULES_DIR = fileURLToPath(new URL('../../packages/rules/', import.meta.url));
const ENDPOINT = '/__jupjup/rules';

/** packages/rules 아래의 규칙 JSON 파일 (하위 폴더, package.json 제외) */
async function ruleFiles(dir = RULES_DIR): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await ruleFiles(p)));
    else if (e.name.endsWith('.json') && dir !== RULES_DIR) out.push(p);
  }
  return out.sort();
}

export async function loadAllRules(): Promise<unknown[]> {
  const all: unknown[] = [];
  for (const f of await ruleFiles()) all.push(...(JSON.parse(await readFile(f, 'utf8')) as unknown[]));
  return all;
}

/**
 * 개발 서버 전용 규칙 저장소.
 * 브라우저(pnpm dev)와 Tauri 개발 창(pnpm dev:tauri)이 packages/rules/<등급>/<부위>.json 을 읽고 쓴다.
 * 저장 시 규칙마다 파일을 다시 배치하고, 비게 된 파일은 지운다.
 */
export function devRuleStore(): Plugin {
  return {
    name: 'jupjup-dev-rule-store',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(ENDPOINT, async (req, res) => {
        try {
          if (req.method === 'GET') {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(await loadAllRules()));
            return;
          }
          if (req.method === 'PUT') {
            let body = '';
            for await (const chunk of req) body += chunk;
            const parsed = parseRules(JSON.parse(body));
            if (!parsed.ok) {
              // 스키마에 안 맞는 규칙은 파일에 쓰지 않는다
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ errors: parsed.errors }));
              return;
            }
            const groups = groupRulesByFile(parsed.rules);
            for (const [rel, rules] of groups) {
              const file = join(RULES_DIR, rel);
              await mkdir(dirname(file), { recursive: true });
              await writeFile(file, formatRulesJson(rules));
            }
            for (const f of await ruleFiles()) {
              if (!groups.has(relative(RULES_DIR, f))) await rm(f);
            }
            res.statusCode = 204;
            res.end();
            return;
          }
          res.statusCode = 405;
          res.end();
        } catch (e) {
          res.statusCode = 500;
          res.end(String(e));
        }
      });
    },
  };
}
