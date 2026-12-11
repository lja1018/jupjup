import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { devRuleStore } from './dev-rule-store';

/** Tauri 앱이 읽고 쓰는 규칙 폴더 (이 저장소의 packages/rules) */
const RULES_DIR = fileURLToPath(new URL('../../packages/rules', import.meta.url));

export default defineConfig({
  plugins: [react(), devRuleStore()],
  define: { __JUPJUP_RULES_DIR__: JSON.stringify(RULES_DIR) },
  // Tauri: 개발 서버가 Rust 빌드 출력을 감시하지 않게
  server: { port: 5173, strictPort: true, watch: { ignored: ['**/src-tauri/**'] } },
  clearScreen: false,
});
