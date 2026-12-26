// ray develop + 공유 패키지 감시.
// ray develop 은 apps/raycast/src 만 지켜봐서 packages/{core,ui-core,casc} 코드·용어집(terms.json)이나
// 번들된 게임 데이터(packages/data/game)가 바뀌어도 다시 빌드하지 않는다.
// 그쪽이 바뀌면 src/build.generated.ts 의 수정 시각을 갱신해 ray 가 다시 빌드하게 한다.
// (규칙 packages/rules 는 실행 중에 읽으므로 감시하지 않는다)
import { spawn } from 'node:child_process';
import { utimesSync, watch } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = (p) => fileURLToPath(new URL(`../../../${p}`, import.meta.url));
const trigger = fileURLToPath(new URL('../src/build.generated.ts', import.meta.url));
const dirs = ['packages/core/src', 'packages/ui-core/src', 'packages/casc/src', 'packages/data/game'];

let timer;
const kick = (dir, file) => {
  if (!file || /\.test\.ts$/.test(file)) return; // 테스트 파일은 번들에 안 들어감
  clearTimeout(timer);
  timer = setTimeout(() => {
    const now = new Date();
    utimesSync(trigger, now, now);
    console.log(`[jupjup] ${dir}/${file} 변경 → Raycast 다시 빌드`);
  }, 300);
};

const watchers = dirs.map((d) => watch(root(d), { recursive: true }, (_e, file) => kick(d, file)));

const ray = spawn('ray', ['develop'], { stdio: 'inherit' });
const stop = () => {
  for (const w of watchers) w.close();
  ray.kill('SIGTERM');
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
ray.on('exit', (code) => {
  for (const w of watchers) w.close();
  process.exit(code ?? 0);
});
