import type { UpdateHost } from '@jupjup/core';
import { Channel, invoke } from '@tauri-apps/api/core';
import { version } from '../../../../package.json';

const STATE_KEY = 'jupjup.update';
const isTauri = '__TAURI_INTERNALS__' in window;

/** 데스크톱 업데이트 구현. 개발 화면·브라우저·업데이트 설정이 없는 빌드(Mac 포함)면 null */
export async function createUpdateHost(): Promise<UpdateHost | null> {
  if (import.meta.env.DEV || !isTauri || !(await invoke<boolean>('update_ready'))) return null;
  return {
    currentVersion: version,
    async fetchJson(url) {
      const res = await fetch(url, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
    loadState: async () => JSON.parse(localStorage.getItem(STATE_KEY) ?? 'null') as unknown,
    saveState: async (state) => localStorage.setItem(STATE_KEY, JSON.stringify(state)),
    // Tauri 업데이터가 읽는 파일 (설치 파일 주소 + 서명)
    canInstall: (release) => release.assets.some((a) => a.name === 'latest.json'),
    async install(_release, onProgress) {
      await invoke('install_update', { onProgress: new Channel<number>(onProgress) });
      return 'restarting';
    },
  };
}
