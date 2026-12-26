import type { CascHost, FileWriter } from '@jupjup/casc';
import { invoke } from '@tauri-apps/api/core';

/** 받기·저장은 Rust (src-tauri/src/game_files.rs), 압축 풀기는 웹뷰 */
export const tauriCascHost: CascHost = {
  fetch: async (url, range) => new Uint8Array(await invoke<ArrayBuffer>('game_files_fetch', { url, range })),
  inflate,
  async readCache() {
    const data = new Uint8Array(await invoke<ArrayBuffer>('game_files_read_cache'));
    return data.length ? data : undefined;
  },
  writeCache: (data) => invoke('game_files_write_cache', data),
};

export async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** 받는 폴더에 쓴다. 저장은 다 받은 뒤 game_files_save 가 하고, 그만두면 폴더를 통째로 비운다 */
export const tauriFileWriter: FileWriter = {
  async create(path) {
    const append = (data: Uint8Array) => invoke<void>('game_files_append', data, { headers: { path } });
    await append(new Uint8Array()); // 빈 파일도 만들어지게
    return { write: append, finish: async () => {}, discard: async () => {} };
  },
};
