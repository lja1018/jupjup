import { ITEM_QUALITIES, QUALITY_KEYWORDS, type QuickGroup } from '@jupjup/core';
import type { AppraiseScreen, CardLine, Narrow, ResultGroup } from './layout';

/** 묶음이 이만큼 많으면(방패 16, 투구 15) 좁히는 줄을 맨 앞에 둔다. 그보다 좁은 검색어(팔라딘 방패 6, 활 7)의 화면은 그대로 */
const MANY_GROUPS = 10;

/** 무엇으로 좁힐지 (설정에 저장, 기본 등급 — 사용자 2026-12-25) */
export type NarrowBy = 'quality' | 'type';
/** 설정 문구. Raycast 설정 화면(package.json)은 코드를 못 읽어 같은 문구를 직접 적는다 (narrow.real.test.ts 가 대조) */
export const NARROW_SETTING: { title: string; options: { value: NarrowBy; title: string }[] } = {
  title: '많은 결과 좁히기',
  options: [
    { value: 'quality', title: '등급' },
    { value: 'type', title: '종류' },
  ],
};
/** 저장된 값 → 기준 (모르는 값은 등급) */
export const parseNarrowBy = (saved: unknown): NarrowBy => NARROW_SETTING.options.find((o) => o.value === saved)?.value ?? 'quality';

/** 목록에 나오는 줄 수 (전체 비교·'쓸모있는 옵션 없음' 포함) */
const lineCount = (g: ResultGroup) => (g.empty ? 1 : g.items.length + (g.compare ? 1 : 0));

/**
 * 넓은 검색어를 좁히는 줄. 고르면 검색어가 바뀐다 (사용자 2026-12-25, 시안 F-1).
 * 등급: "방패" → 매직 방패 16줄 · 레어 방패 6줄 … / 종류: "방패" → 팔라딘 방패 18줄 · 부두 머리 15줄 …
 * @param found 지금 결과 중 아이템 묶음. 성립하는 규칙이 있는 등급·종류만 쓴다
 * @param search 좁힌 검색어의 화면 (좁히는 줄 없이) — 줄 수를 고른 뒤의 화면과 똑같이 센다
 */
export function narrowResults(by: NarrowBy, query: string, ethereal: boolean, groups: ResultGroup[], found: QuickGroup[], search: (query: string) => AppraiseScreen): Narrow | undefined {
  if (groups.length < MANY_GROUPS) return undefined;
  const useful = found.filter((g) => g.hits.length);
  const payloads =
    by === 'quality'
      ? ITEM_QUALITIES.filter((q) => useful.some((g) => g.quality === q)).map((q) => `${QUALITY_KEYWORDS[q][0]} ${query.trim()}`)
      : [...new Set(useful.filter((g) => !g.unique).map((g) => `${ethereal ? '에테 ' : ''}${g.item.label.ko || g.item.label.en}`))];
  const options = payloads.flatMap((payload) => {
    const inside = search(payload).groups;
    // "방패" 안의 일반 방패처럼 그 종류만 가리키는 검색어가 없으면 골라도 좁혀지지 않는다
    if (!inside.length || inside.length >= groups.length) return [];
    const rows = inside.map((g): CardLine[] => [
      { text: g.header.title, tone: g.empty ? 'hint' : 'text' },
      { text: g.empty ? (g.empty.mark ?? g.empty.title) : `${lineCount(g)}줄`, tone: 'hint' },
    ]);
    return [{
      action: { id: 'search' as const, label: payload, payload },
      count: `${inside.reduce((n, g) => n + lineCount(g), 0)}줄`,
      card: { blocks: [{ kind: 'line' as const, line: { text: payload, tone: 'name' as const } }, { kind: 'table' as const, rows }] },
    }];
  });
  return options.length > 1 ? { title: by === 'quality' ? '등급으로 좁히기' : '종류로 좁히기', options } : undefined;
}
