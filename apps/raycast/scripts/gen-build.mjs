// 빌드 전에 규칙을 어디서 읽을지 src/build.generated.ts 로 기록한다.
//   dev     = 이 워크트리의 packages/rules 를 실행 중에 읽고 쓴다 (절대 경로 기록)
//   release = 지금의 packages/rules 를 통째로 번들 (읽기 전용, 저장소 경로는 남기지 않는다)
import { copyFileSync, cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const mode = process.argv[2];
if (mode !== 'dev' && mode !== 'release') throw new Error('사용법: node scripts/gen-build.mjs <dev|release>');

const repo = new URL('../../../', import.meta.url);
const rulesDir = new URL('packages/rules/', repo);
const json = (path) => JSON.parse(readFileSync(new URL(path, rulesDir), 'utf8'));

function bundle() {
  const rules = {};
  for (const quality of readdirSync(rulesDir, { withFileTypes: true }).filter((d) => d.isDirectory()))
    for (const file of readdirSync(new URL(`${quality.name}/`, rulesDir)).filter((n) => n.endsWith('.json')))
      rules[`${quality.name}/${file}`] = json(`${quality.name}/${file}`);
  return { rules, notes: json('notes.json'), notValuable: json('not-valuable.json') };
}

// 카드에 쓰는 글꼴은 원본 하나만 커밋하고(packages/ui-core/fonts) 확장의 assets 에는 빌드할 때 복사한다. 저작권 안내도 함께
for (const [from, to] of [['Maplestory OTF Light.otf', 'Maplestory OTF Light.otf'], ['README.md', 'Maplestory OTF Light.LICENSE.md']])
  copyFileSync(new URL(`packages/ui-core/fonts/${from}`, repo), new URL(`../assets/${to}`, import.meta.url));

// 아이템 그림도 원본 폴더 하나만 커밋하고 복사한다 (폴더를 빼면 그림 없이 빌드된다)
const images = new URL('packages/data/images/', repo);
const imageAssets = new URL('../assets/items/', import.meta.url);
rmSync(imageAssets, { recursive: true, force: true });
if (existsSync(images)) cpSync(images, imageAssets, { recursive: true });

const repoPath = mode === 'dev' ? fileURLToPath(repo).replace(/[\\/]$/, '') : null;
const rules = mode === 'release' ? bundle() : null;
writeFileSync(
  new URL('../src/build.generated.ts', import.meta.url),
  `// 자동 생성 (scripts/gen-build.mjs ${mode}) — 커밋하지 않음
import type { RuleBundle } from '@jupjup/core';
/** 개발 빌드: dev 를 띄운 워크트리. 릴리스 빌드: null */
export const REPO_PATH: string | null = ${JSON.stringify(repoPath)};
/** 릴리스 빌드: 빌드 당시 packages/rules 전체. 개발 빌드: null */
export const RULE_BUNDLE = ${JSON.stringify(rules)} as unknown as RuleBundle | null;
`,
);
