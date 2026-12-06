import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { devRuleStore } from './dev-rule-store';

export default defineConfig({
  plugins: [react(), devRuleStore()],
  server: { port: 5173, strictPort: true },
});
