/**
 * 주소에 남기는 화면 상태 (?q=검색어&tab=탭). 북마크·공유·새로고침 때 그 화면으로 시작.
 * 경로(웹 배포의 /jupjup/ 등)·해시는 그대로 두고 물음표 뒤만 바꾼다. 방문 기록은 쌓지 않음 (replaceState)
 */

export function readUrlParam(key: 'q' | 'tab'): string {
  try {
    return new URLSearchParams(location.search).get(key) ?? '';
  } catch {
    return '';
  }
}

/** 빈 값이면 지움 */
export function writeUrlParam(key: 'q' | 'tab', value: string): void {
  try {
    const url = new URL(location.href);
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  } catch {
    /* 너무 자주 바꾸면 막는 브라우저(Safari)·주소를 못 바꾸는 환경 — 주소만 안 바뀜 */
  }
}

/** 처음 화면으로 (검색어·탭 모두 지움) */
export function clearUrlState(): void {
  writeUrlParam('q', '');
  writeUrlParam('tab', '');
}
