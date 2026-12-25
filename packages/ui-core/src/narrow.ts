import { ITEM_QUALITIES, QUALITY_KEYWORDS, type ItemQuality } from '@jupjup/core';
import type { AppraiseScreen, CardLine, Narrow, ResultGroup } from './layout';

/** 묶음이 이만큼 많으면(방패 16, 투구 15) 등급으로 좁히는 줄을 맨 앞에 둔다. 그보다 좁은 검색어(팔라딘 방패 6, 활 7)의 화면은 그대로 */
const MANY_GROUPS = 10;

/** 목록에 나오는 줄 수 (전체 비교·'쓸모있는 옵션 없음' 포함) */
const lineCount = (g: ResultGroup) => (g.empty ? 1 : g.items.length + (g.compare ? 1 : 0));

/**
 * 넓은 검색어를 등급으로 좁히기: "방패" → 매직 방패 16줄 · 레어 방패 6줄 … (사용자 2026-12-25, 시안 F-1). 고르면 검색어가 바뀐다.
 * @param found 지금 결과에서 성립하는 규칙이 있는 등급
 * @param search 좁힌 검색어의 화면 — 줄 수를 고른 뒤의 화면과 똑같이 센다
 */
export function narrowByQuality(query: string, groups: ResultGroup[], found: Set<ItemQuality>, search: (query: string) => AppraiseScreen): Narrow | undefined {
  if (groups.length < MANY_GROUPS || found.size < 2) return undefined;
  const options = ITEM_QUALITIES.filter((q) => found.has(q)).map((quality) => {
    const payload = `${QUALITY_KEYWORDS[quality][0]} ${query.trim()}`;
    const inside = search(payload).groups;
    const rows = inside.map((g): CardLine[] => [
      { text: g.header.title, tone: g.empty ? 'hint' : 'text' },
      { text: g.empty ? (g.empty.mark ?? g.empty.title) : `${lineCount(g)}줄`, tone: 'hint' },
    ]);
    return {
      action: { id: 'search' as const, label: payload, payload },
      count: `${inside.reduce((n, g) => n + lineCount(g), 0)}줄`,
      card: { blocks: [{ kind: 'line' as const, line: { text: payload, tone: 'name' as const } }, { kind: 'table' as const, rows }] },
    };
  });
  return { title: '등급으로 좁히기', options };
}
