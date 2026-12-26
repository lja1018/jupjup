/** 이만큼 아무것도 오지 않으면 연결이 멈춘 것으로 본다 (전체 시간은 제한하지 않는다 — 느린 연결도 끝까지 받게) */
const STALL_TIMEOUT = 30_000;

/** 파일(range 를 주면 그 [시작, 끝) 바이트만)을 메모리로 받는다. 응답을 기다릴 때든 받는 중이든 stallTimeout(ms) 동안 아무것도 오지 않으면 던진다 */
export async function download(
  url: string,
  { onProgress, stallTimeout = STALL_TIMEOUT, range }: { onProgress?: (ratio: number) => void; stallTimeout?: number; range?: readonly [number, number] } = {},
): Promise<Buffer> {
  const stalled = new AbortController();
  const timer = setTimeout(() => stalled.abort(), stallTimeout);
  try {
    const res = await fetch(url, { signal: stalled.signal, ...(range ? { headers: { range: `bytes=${range[0]}-${range[1] - 1}` } } : {}) });
    if (!res.ok || !res.body || (range && res.status !== 206)) throw new Error(`내려받기 실패 (HTTP ${res.status})`);
    timer.refresh();
    const total = Number(res.headers.get('content-length'));
    const chunks: Uint8Array[] = [];
    let received = 0;
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      timer.refresh();
      chunks.push(chunk);
      received += chunk.length;
      if (total > 0) onProgress?.(Math.min(1, received / total));
    }
    return Buffer.concat(chunks);
  } catch (e) {
    if (stalled.signal.aborted) throw new Error(`${Math.round(stallTimeout / 1000)}초 동안 받은 것이 없어 멈췄습니다. 인터넷 연결을 확인해 주세요`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
