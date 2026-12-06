import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const RULES_FILE = fileURLToPath(new URL('../../packages/rules/rules.json', import.meta.url));
const ENDPOINT = '/__jupjup/rules';

/**
 * 개발 서버 전용 규칙 저장소.
 * Tauri 를 붙이기 전까지 브라우저에서 packages/rules/rules.json 을 읽고 쓴다.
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
            res.end(await readFile(RULES_FILE, 'utf8'));
            return;
          }
          if (req.method === 'PUT') {
            let body = '';
            for await (const chunk of req) body += chunk;
            const rules = JSON.parse(body);
            if (!Array.isArray(rules)) throw new Error('rules must be an array');
            await writeFile(RULES_FILE, JSON.stringify(rules, null, 2) + '\n');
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
