// 빌드 전에 저장소 절대 경로를 src/repo-path.generated.ts 로 기록 (설정을 비워 두면 이 경로를 쓴다)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../../../', import.meta.url)).replace(/\/$/, '');
writeFileSync(
  new URL('../src/repo-path.generated.ts', import.meta.url),
  `// 자동 생성 (scripts/gen-repo-path.mjs) — 커밋하지 않음\nexport const REPO_PATH = ${JSON.stringify(repo)};\n`,
);
