import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { devRuleStore } from './dev-rule-store';

export default defineConfig({
  plugins: [react(), devRuleStore()],
  // Tauri: 개발 서버가 Rust 빌드 출력을 감시하지 않게
  server: { port: 5173, strictPort: true, watch: { ignored: ['**/src-tauri/**'] } },
  clearScreen: false,
});
