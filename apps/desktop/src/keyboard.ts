import { useEffect, type RefObject } from 'react';

/** ↑↓ 이동 (검색창 밖에서도). ←→ 는 쓰지 않음 (사용자 2026-12-24). Raycast 는 목록이 원래 키보드로 움직여서 해당 없음 */

/** ↑ = 앞(-1), ↓ = 뒤(1). 다른 키, 수식키를 함께 누르거나 한글 조합 중이면 null */
export function arrowKey(e: KeyboardEvent): -1 | 1 | null {
  if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return null;
  return e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : null;
}

/** Esc. 이미 다른 곳에서 썼거나, 수식키를 함께 누르거나, 한글 조합을 끝내는 Esc(229 = 조합 직후의 키, Safari)면 아니다 */
export function isEscape(e: KeyboardEvent): boolean {
  return e.key === 'Escape' && !e.defaultPrevented && !e.isComposing && e.keyCode !== 229 && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey;
}

/** 펼쳐진 고르기 상자의 Esc 는 상자를 접는 데 쓴다 (:open 을 모르는 브라우저는 펼친 동안 키를 보내지 않는 것으로 본다) */
export function isOpenSelect(el: Element | null): boolean {
  try {
    return !!el?.matches('select:open');
  } catch {
    return false;
  }
}

/** ↑↓ 를 스스로 쓰는 곳 (여러 줄 입력, 고르기 상자) */
export function keepsArrows(el: Element | null): boolean {
  return el instanceof HTMLElement && (el.isContentEditable || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement);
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

/** 화면 안의 버튼·입력 칸을 ↑↓ 로 옮겨 다니기. 접힌 곳·숨은 것은 건너뜀 */
export function useArrowFocus(container: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const step = arrowKey(e);
      const root = container.current;
      if (!step || !root || keepsArrows(document.activeElement)) return;
      const stops = [...root.querySelectorAll<HTMLElement>(STOPS)].filter((x) => x.getClientRects().length > 0);
      if (moveFocus(stops, step)) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [container]);
}
