import { useEffect, type RefObject } from 'react';

/** 방향키 이동 (검색창 밖에서도). Raycast 는 목록이 원래 키보드로 움직여서 해당 없음 */

/** 방향키 하나 → 앞(-1)·뒤(1), 방향(세로·가로). 수식키를 함께 누르거나 한글 조합 중이면 null */
export function arrowKey(e: KeyboardEvent): { step: -1 | 1; vertical: boolean } | null {
  if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return null;
  switch (e.key) {
    case 'ArrowUp':
      return { step: -1, vertical: true };
    case 'ArrowDown':
      return { step: 1, vertical: true };
    case 'ArrowLeft':
      return { step: -1, vertical: false };
    case 'ArrowRight':
      return { step: 1, vertical: false };
    default:
      return null;
  }
}

/** 방향키를 스스로 쓰는 곳 (글자 입력 칸의 ←→, 여러 줄 입력, 고르기 상자) */
export function keepsArrows(el: Element | null, vertical: boolean): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  if (el instanceof HTMLInputElement) return !['checkbox', 'radio', 'button'].includes(el.type) && !vertical;
  return false;
}

/** 지금 포커스에서 step 만큼 옮기기. 목록 밖이면 앞으로는 첫 칸, 뒤로는 마지막 칸 */
export function moveFocus(stops: HTMLElement[], step: -1 | 1): boolean {
  if (!stops.length) return false;
  const at = stops.indexOf(document.activeElement as HTMLElement);
  const next = at < 0 ? (step > 0 ? 0 : stops.length - 1) : Math.min(Math.max(at + step, 0), stops.length - 1);
  stops[next]!.focus();
  return true;
}

const STOPS = 'button:not(:disabled), input:not(:disabled), summary';

/** 화면 안의 버튼·입력 칸을 방향키로 옮겨 다니기 (↓→ 다음, ↑← 앞). 접힌 곳·숨은 것은 건너뜀 */
export function useArrowFocus(container: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = arrowKey(e);
      const root = container.current;
      if (!key || !root || keepsArrows(document.activeElement, key.vertical)) return;
      const stops = [...root.querySelectorAll<HTMLElement>(STOPS)].filter((x) => x.getClientRects().length > 0);
      if (moveFocus(stops, key.step)) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [container]);
}
