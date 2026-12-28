import { uniqueNotes } from './item-card';
import type { Row } from './layout';

/** 참고 문장을 항목으로 ("A. B." → ["A", "B"]) */
export function noteLines(note?: string): string[] {
  return (note ?? '').split(/(?<=[.])\s+/).map((x) => x.replace(/\.$/, '').trim()).filter(Boolean);
}

/**
 * 목록형 메모 "제목 — 가 / 나 / 다" → 제목 + 항목 (한 줄로 이어 쓰면 읽기 어려워서 줄을 나눈다).
 * 그 꼴이 아니면 items 가 비고 head = 메모 그대로. 끝 마침표는 뺀다
 */
export function noteOutline(note: string): { head: string; items: string[] } {
  const text = note.trim().replace(/\.$/, '');
  const i = text.indexOf(' — ');
  const items = i < 0 ? [] : text.slice(i + 3).split(' / ').map((x) => x.trim()).filter(Boolean);
  return items.length > 1 ? { head: text.slice(0, i).trim(), items } : { head: text, items: [] };
}

/** 앞 문장에 딸린 설명("- …")이면 들여 쓸 글자, 아니면 undefined (사용자 2026-12-28: "2솟에 우움 작. - 상처 악화 …") */
export const subNote = (line: string): string | undefined => (line.startsWith('- ') ? line.slice(2) : undefined);

/** 종류 공통 메모를 문장마다 한 줄로 */
export function pinnedLines(pinned: Row[]): string[] {
  return uniqueNotes(pinned.flatMap((r) => [...noteLines(r.text), ...(r.children ?? []).map((x) => x.text)]));
}
